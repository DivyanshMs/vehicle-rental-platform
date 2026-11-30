# Technical Architecture — Vehicle Rental Marketplace

## 1. Agreed Technology Stack

All architectural decisions in this document adhere to the agreed stack:

| Layer | Technology | Role & Justification |
| :--- | :--- | :--- |
| **Frontend & App Server** | **Next.js (App Router), TypeScript, Tailwind CSS** | Unified full-stack framework supporting Server Components for fast SEO-friendly public discovery, Route Handlers (`app/api/...`) for secure server-side business logic, and type-safe UI development. |
| **Hosting** | **Vercel** | Native deployment target for Next.js App Router, providing edge/serverless execution, environment variable management, and preview deployments. |
| **Database & Geospatial** | **Supabase PostgreSQL + PostGIS** | Relational ACID database for strict booking/inventory integrity, combined with PostGIS (`GEOGRAPHY`) for accurate spherical radius searches and distance sorting, plus Row Level Security (RLS). |
| **Authentication** | **Supabase Auth** | Managed authentication (email/password, session JWTs, password reset) integrated directly with PostgreSQL RLS via `auth.uid()`. |
| **File Storage** | **Supabase Storage** | Object storage for vehicle photographs and provider verification documents, with bucket-level access policies and signed URLs for private documents. |
| **Mapping & Location** | **Leaflet** | Lightweight, open-source interactive map rendering for displaying shops, selecting manual search locations via map pin, and visualizing search radius without vendor lock-in. |
| **Payments (Future Phase)** | **Razorpay** | Payment gateway for server-side order creation, checkout verification, and webhook-driven settlement/refund tracking. Designed in architecture now; integrated in a later phase. |

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    Client["Browser / Client (Next.js + Tailwind + Leaflet)"]
    Vercel["Next.js App Router on Vercel (Server Components + Route Handlers)"]
    Auth["Supabase Auth (JWT Sessions)"]
    DB["Supabase PostgreSQL + PostGIS (RLS + Atomic RPCs)"]
    Storage["Supabase Storage (Vehicle Images + Verification Docs)"]
    Razorpay["Razorpay API & Webhooks (Later Phase)"]

    Client -->|"HTTPS / Page & API Requests"| Vercel
    Client -->|"Auth Session / Token"| Auth
    Client -->|"Direct Signed/Public Image Reads"| Storage
    Vercel -->|"Verify JWT / Admin Service Role"| Auth
    Vercel -->|"Parameterized Queries & RPCs"| DB
    Vercel -->|"Signed Upload/Download URLs"| Storage
    Vercel -->|"Server-side Orders & Reconciliation"| Razorpay
    Razorpay -->|"Signed Webhooks"| Vercel
```

### Key Architectural Boundaries
1. **Browser Client:** Handles UI rendering, browser geolocation (`navigator.geolocation`), Leaflet map interaction, and client-side form validation. Never trusted for pricing, availability, or authorization decisions.
2. **Next.js Server (Route Handlers & Server Components):** Enforces authentication, role checks, input validation, pricing calculation, booking orchestration, Razorpay order/webhook verification, and admin operations.
3. **Supabase PostgreSQL + PostGIS:** Serves as the single source of truth for state, enforces Row Level Security (RLS), runs PostGIS spatial queries, and guarantees zero double-booking via database-level exclusion constraints and transactional RPCs.

---

## 3. Location-Based Search Architecture (PostGIS + Leaflet)

### 3.1 Coordinate Representation
- Every `rental_shops` record stores a `location` column of type `GEOGRAPHY(POINT, 4326)` (WGS 84), representing `(longitude, latitude)`.
- Using `GEOGRAPHY` rather than `GEOMETRY` ensures distance calculations account for Earth's curvature and return results directly in **meters**, avoiding projection distortion across regions.

### 3.2 Radius Search & Distance Sorting
- **Query Pattern:** A PostgreSQL RPC function (e.g., `search_nearby_shops`) accepts `(lat, lng, radius_km, start_time, end_time, filters...)` with `radius_km` defaulting to `10`.
- **Spatial Filter:** Uses `ST_DWithin(shop.location, ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography, radius_km * 1000)` which leverages a **GiST index** on `shop.location` for fast bounding-box pre-filtering before exact spherical distance evaluation.
- **Distance Calculation & Sorting:** Computes `ST_Distance(shop.location, search_point) AS distance_meters` and sorts `ORDER BY distance_meters ASC`.
- **Public Visibility Gating:** The spatial query joins `providers` and `vehicles`, filtering strictly for:
  - `providers.verification_status = 'approved'` AND `providers.is_suspended = false`
  - `rental_shops.verification_status = 'approved'` AND `rental_shops.is_active = true`
  - `vehicles.is_active = true`
  - Optional availability filter: excludes vehicles with overlapping active bookings (`pending`, `confirmed`, `active`) or `vehicle_blocks` in `[start_time, end_time)`.

### 3.3 Geolocation & Manual Location Flow
- **Browser Geolocation:** Client requests `navigator.geolocation.getCurrentPosition()`. On success, passes `(lat, lng)` to the search API and centers the Leaflet map.
- **Manual Location Selection:** If geolocation is denied, timed out, or the user wants to search elsewhere, the user can either:
  - Click/drag a pin on the Leaflet map to pick exact coordinates, or
  - Enter a city/address via a geocoding search input (resolved to `(lat, lng)`).
- **Privacy:** Customer search coordinates are passed as query parameters for search only and are not stored in the database unless the customer explicitly submits a delivery address for a booking.

---

## 4. Concurrency & Double-Booking Prevention

Preventing simultaneous requests from reserving the same physical vehicle is enforced at **two** coordinated layers:

1. **Database Exclusion Constraint (Hard Guarantee):**
   - Using PostgreSQL `btree_gist`, the `bookings` table defines an `EXCLUDE USING GIST` constraint on `(vehicle_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&)` filtered `WHERE (status IN ('pending', 'confirmed', 'active'))`.
   - Even under extreme concurrency, PostgreSQL will reject any overlapping insert/update with a `23P01` (`exclusion_violation`) error.
2. **Transactional Booking RPC (`create_booking_atomic`):**
   - Acquires a row-level lock (`SELECT ... FOR UPDATE`) on the target `vehicles` record to serialize concurrent booking attempts for that physical unit.
   - Verifies provider/shop/vehicle approval and active status.
   - Verifies no overlap against `vehicle_blocks` (maintenance/manual blocks) and active `bookings` (including any configured turnaround buffer).
   - Computes and snapshots pricing server-side.
   - Inserts the `bookings` row and initial `payments` row in the same ACID transaction.
   - Maps `exclusion_violation` or overlap checks to HTTP `409 Conflict`.

---

## 5. Payment Architecture (Razorpay — Later Phase Design)

Although Razorpay integration will be implemented in a later phase, the architecture and data model support the full lifecycle from day one:

### 5.1 Server-Side Order Creation
- When a booking is ready for online payment, the client calls `POST /api/payments/create-order` with `booking_id`.
- The Next.js server validates that the authenticated user owns the booking, the booking is in `pending` state, and no paid payment exists.
- The server calculates the exact amount from the booking's snapshotted `total_amount` (in smallest currency unit, e.g., paise) and calls Razorpay Orders API using server-only `RAZORPAY_KEY_SECRET`.
- The server records `gateway_order_id` on the `payments` table and returns the order ID + public `RAZORPAY_KEY_ID` to the client for Checkout.

### 5.2 Payment Verification
- After Razorpay Checkout succeeds on the client, the client sends `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` to `POST /api/payments/verify`.
- The server computes `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` using constant-time comparison (`crypto.timingSafeEqual`).
- On valid signature, the server updates `payments.status` to `paid` (or `authorized` if capture is separate) and updates the booking if auto-confirmation on payment is enabled.

### 5.3 Webhook Processing & Duplicate Event Handling
- Razorpay sends asynchronous events (e.g., `payment.captured`, `payment.failed`, `refund.processed`) to `POST /api/webhooks/razorpay`.
- **Raw Body Signature Check:** The Route Handler reads the raw request body (`request.text()`) and verifies the `X-Razorpay-Signature` header using `RAZORPAY_WEBHOOK_SECRET`. Invalid signatures return `401 Unauthorized`.
- **Idempotency / Duplicate Handling:** Before applying state changes, the server inserts the event's unique `x-razorpay-event-id` (or composite `event + entity_id`) into `payment_webhook_events` with a `UNIQUE` constraint. If the insert conflicts (`23505`), the server returns `200 OK` immediately without re-processing.
- **Out-of-Order Safety:** Webhook handlers check current `payments.status` before transitioning (e.g., a delayed `payment.authorized` event must not overwrite an already `paid` or `refunded` record).

### 5.4 Payment Reconciliation
- **Why:** Client verification calls can drop due to network loss, and webhooks can be delayed.
- **Mechanism:**
  1. **On-Demand / Admin Reconciliation:** Administrators can trigger `POST /api/admin/payments/[id]/reconcile`, which queries Razorpay's Fetch Order / Fetch Payments API for `gateway_order_id` and syncs the local `payments` record.
  2. **Scheduled Reconciliation:** A periodic cron job (e.g., Vercel Cron calling an authenticated internal endpoint) scans `payments` stuck in `pending`/`initiated` older than `15 minutes`, fetches authoritative status from Razorpay, and reconciles `paid` or `failed` states—logging all transitions in `payment_events` / `audit_logs`.

---

## 6. File Storage Architecture (Supabase Storage)

Two logical buckets are defined:
1. **`vehicle-images` (Public Read, Authenticated Provider Write):**
   - Stores vehicle photographs organized by `{provider_id}/{shop_id}/{vehicle_id}/{image_id}.{ext}`.
   - Upload is gated by signed upload URLs or server-side Route Handlers verifying vehicle ownership, MIME type (`image/jpeg`, `image/png`, `image/webp`), and max file size (e.g., `5 MB`).
2. **`provider-documents` (Private Bucket):**
   - Stores sensitive business registration/tax documents submitted during provider applications.
   - Never publicly accessible; readable only by the owning provider and administrators via short-lived signed URLs generated server-side.

---

## 7. Documented Technical Decisions & Tradeoffs

1. **Next.js Route Handlers + Supabase RPCs vs. Direct Client-to-DB Writes:**
   - *Decision:* All sensitive mutations (booking creation, pricing, status transitions, admin approvals, payment verification) go through Next.js Route Handlers calling PostgreSQL RPCs or parameterized queries.
   - *Rationale:* Prevents client-side price tampering, enforces multi-step business rules atomically, and centralizes audit logging, while RLS provides defense-in-depth.
2. **PostgreSQL `EXCLUDE USING GIST` + Row Lock vs. Application-Level Locks:**
   - *Decision:* Enforce double-booking prevention inside PostgreSQL rather than in-memory or Redis locks.
   - *Rationale:* Serverless functions on Vercel are stateless and horizontally scaled; database-level exclusion constraints are ACID-guaranteed and require no extra infrastructure.
3. **Leaflet vs. Proprietary Map SDKs:**
   - *Decision:* Use Leaflet for map rendering.
   - *Rationale:* Zero licensing cost, lightweight bundle, and works cleanly with standard WGS 84 coordinates returned by PostGIS.
