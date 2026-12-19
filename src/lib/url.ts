import { sanitizeRedirectPath } from "@/lib/auth/guards";

/**
 * Resolves the canonical site origin across client, Vercel preview/production, and local dev.
 */
export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }

  const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (process.env.VERCEL_ENV === "production" && productionDomain) {
    return `https://${productionDomain.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  return "http://localhost:3000";
}

/**
 * Builds an absolute `/auth/callback` URL with an optional sanitized `next` path.
 */
export function getAuthCallbackUrl(nextPath?: string | null): string {
  const callbackUrl = new URL("/auth/callback", getSiteUrl());
  const safeNext = nextPath ? sanitizeRedirectPath(nextPath, "") : "";
  if (safeNext) {
    callbackUrl.searchParams.set("next", safeNext);
  }
  return callbackUrl.toString();
}
