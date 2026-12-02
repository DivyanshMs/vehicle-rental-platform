"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Signs the user out via POST /api/auth/logout and refreshes server state.
 */
export function LogoutButton({
  variant = "ghost",
  redirectTo = "/login",
}: {
  variant?: "ghost" | "outline";
  redirectTo?: string | null;
}) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  async function handleLogout() {
    setIsLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      if (redirectTo) {
        router.push(redirectTo);
      }
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Button variant={variant} size="sm" onClick={handleLogout} isLoading={isLoading}>
      Log Out
    </Button>
  );
}
