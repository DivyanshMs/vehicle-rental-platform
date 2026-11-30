export const siteConfig = {
  name: "RentLocal",
  description: "Multi-provider local vehicle rental marketplace",
  defaultRadiusKm: 10,
  radiusOptionsKm: [5, 10, 25, 50, 100] as const,
  defaultCurrency: "INR",
} as const;
