export const siteConfig = {
  name: "RENT&GO",
  description: "Rent scooters, motorcycles, and cars from verified local shops nearby on RENT&GO.",
  defaultRadiusKm: 10,
  radiusOptionsKm: [5, 10, 25, 50, 100] as const,
  defaultCurrency: "INR",
} as const;
