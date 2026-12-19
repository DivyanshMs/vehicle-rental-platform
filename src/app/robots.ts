import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/url";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/search", "/become-a-provider", "/shops/", "/vehicles/", "/terms", "/privacy", "/cancellation-policy"],
        disallow: [
          "/admin",
          "/admin/",
          "/provider",
          "/provider/",
          "/dashboard",
          "/dashboard/",
          "/api/",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/verify-email",
          "/vehicles/*/checkout",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
