import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ProviderShell } from "@/components/provider/provider-shell";
import { requireProviderPage } from "@/lib/auth/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function ProviderLayout({ children }: { children: ReactNode }) {
  await requireProviderPage("/provider");

  return <ProviderShell>{children}</ProviderShell>;
}
