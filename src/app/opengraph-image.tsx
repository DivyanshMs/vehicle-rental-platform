import { ImageResponse } from "next/og";

export const alt = "RENT&GO — Rent scooters, motorcycles, and cars from verified local shops";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#292928",
          color: "#ffffff",
          padding: "72px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
          }}
        >
          <div
            style={{
              width: "18px",
              height: "18px",
              borderRadius: "4px",
              backgroundColor: "#c3f832",
            }}
          />
          <span
            style={{
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "0.06em",
            }}
          >
            RENT&amp;GO
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "920px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
            }}
          >
            Rent scooters, motorcycles, and cars from local shops nearby.
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#e4e4e2",
              lineHeight: 1.35,
            }}
          >
            Compare live availability and transparent rates across verified neighborhood rental providers.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #3f3f3d",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#c3f832",
          }}
        >
          <span>Shop pickup or local delivery</span>
          <span style={{ color: "#e4e4e2" }}>Verified providers</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
