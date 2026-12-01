import Link from "next/link";
import { LogoutButton } from "@/components/shared/logout-button";
import { TopNavbar } from "@/components/shared/top-navbar";
import { Button } from "@/components/ui/button";
import { customerNavItems } from "@/config/navigation";

/**
 * Customer dashboard navigation bar.
 */
export function CustomerNavbar() {
  return (
    <TopNavbar
      subtitle="Customer Portal"
      navItems={customerNavItems}
      rightSlot={
        <>
          <Link href="/search">
            <Button variant="outline" size="sm">
              Find Vehicles
            </Button>
          </Link>
          <LogoutButton />
        </>
      }
    />
  );
}
