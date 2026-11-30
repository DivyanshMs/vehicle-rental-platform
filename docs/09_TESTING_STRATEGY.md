# Testing Strategy — Vehicle Rental Marketplace

## 1. Testing Philosophy & Pyramid

Every feature must be verified across unit, integration, database security, concurrency, and end-to-end layers before release. Critical marketplace invariants—**zero double-booking**, **multi-provider isolation**, **approval-gated public visibility**, and **payment integrity**—must have automated regression tests.

---

## 2. Unit Testing

**Scope:** Pure TypeScript domain logic isolated from database and network I/O.
- **Pricing Calculations:** Hourly vs. daily rate calculation, delivery fee addition, currency rounding, and rejection of invalid durations (`end_time <= start_time` or past `start_time`).
- **Booking State Machine:** Allowed and disallowed transitions per actor (`customer`, `provider`, `admin`) and terminal state immutability.
- **Operating Hours & Delivery Eligibility:** Validating pickup/return timestamps against shop `operating_hours` JSON and checking `delivery_enabled` / `delivery_radius_km`.
- **Input Validation Schemas:** Request payload validation for shops, vehicles, bookings, and complaints.
- **Payment Signature Helpers:** HMAC-SHA256 generation/verification for Razorpay checkout and webhook signatures (valid, tampered, missing header).

---

## 3. Integration Testing

**Scope:** Next.js Route Handlers and PostgreSQL RPCs running against a local/test Supabase PostgreSQL + PostGIS instance.
- **Discovery & Visibility Gating:** Confirm `GET /api/shops/search` and `GET /api/vehicles/[vehicleId]` return only records where Provider is `approved` (not suspended), Shop is `approved` + `active`, and Vehicle is `active` + not `is_moderated_disabled`.
- **Provider CRUD Lifecycle:** Create application -> admin approve -> create multiple shops -> admin approve shop -> add physical vehicles -> add blocks.
- **Booking Lifecycle APIs:** Create booking -> provider confirm -> mark active -> mark completed -> verify `booking_status_history` and `payments` rows.
- **Admin Audit Trail:** Verify every admin approval, rejection, suspension, moderation, and cancellation writes a corresponding `audit_logs` record.

---

## 4. Database Security Testing (RLS & Isolation)

**Scope:** Direct PostgreSQL / Supabase client queries executed using distinct JWT contexts (`anon`, `customer_1`, `customer_2`, `provider_1`, `provider_2`, `admin`).
- **Multi-Provider Isolation (IDOR Prevention):**
  - `provider_1` attempts to `SELECT`, `UPDATE`, or `DELETE` `provider_2`'s `rental_shops`, `vehicles`, `vehicle_blocks`, or `bookings` -> must return 0 rows or permission denied.
- **Customer Isolation:**
  - `customer_1` attempts to read `customer_2`'s `bookings`, `payments`, or `complaints` -> must return 0 rows.
- **Privilege Escalation Blocks:**
  - `customer_1` or `provider_1` attempts to `UPDATE profiles SET role = 'admin'` or `UPDATE rental_shops SET verification_status = 'approved'` -> must be rejected by RLS.
- **Private Document Protection:**
  - `anon` and `customer_1` attempt to access `provider-documents` storage paths or `providers.tax_id` -> must be denied.
- **Suspended User Enforcement:**
  - Suspended user attempts to create a booking or modify inventory -> blocked at API & RLS layers.

---

## 5. Booking Conflict & Concurrency Testing

**Scope:** Verifying zero double-booking under race conditions and overlapping edge cases.
- **Simultaneous Parallel Requests:**
  - Fire `N` (e.g., 10) concurrent `POST /api/bookings` requests (`Promise.all`) for the **same `vehicle_id`** and overlapping time windows.
  - **Expected Result:** Exactly **1** request succeeds (`201 Created`); all remaining `N - 1` requests fail with `409 Conflict` (`BOOKING_CONFLICT`).
- **Boundary Overlap Cases:**
  - Exact same `[start, end)` -> conflict.
  - Partial overlap (start inside existing, end inside existing, or enclosing existing) -> conflict.
  - Back-to-back non-overlapping `[10:00, 12:00)` and `[12:00, 14:00)` (adjusted for configured turnaround buffer) -> allowed.
- **Maintenance Block Overlap:**
  - Booking overlapping a `vehicle_blocks` row -> rejected with `409 Conflict`.
- **Immediate Slot Release on Cancellation:**
  - Booking A (`pending` or `confirmed`) is cancelled -> Booking B for the exact same slot immediately succeeds (`201 Created`).
- **Different Physical Units in Same Shop:**
  - Two customers book Vehicle Unit 1 and Vehicle Unit 2 at the same shop for the exact same time -> both succeed (`201 Created`).

---

## 6. Payment Testing (Razorpay Integration Phase)

**Scope:** Testing against Razorpay Test Mode / mocked HTTP client without real money movement.
- **Order Creation:** Verify `POST /api/payments/create-order` uses server-side `bookings.total_amount` (ignores any client-supplied amount) and stores `gateway_order_id`.
- **Checkout Signature Verification:** Valid HMAC passes (`paid`); tampered `razorpay_payment_id` or `razorpay_signature` fails (`400`) without updating payment status.
- **Webhook Signature Verification:** Invalid `X-Razorpay-Signature` returns `401 Unauthorized`.
- **Duplicate Webhook Idempotency:** Sending the same `x-razorpay-event-id` twice processes state once, inserts once in `payment_webhook_events`, and returns `200 OK` on the duplicate without double-updating.
- **Out-of-Order Webhooks:** Receiving `payment.authorized` after `payment.captured` (`paid`) does not regress status.
- **Reconciliation:** Simulated missed webhook/client callback where Razorpay order is `paid` while local DB is `initiated` -> reconciliation job updates local DB to `paid`.

---

## 7. Location & PostGIS Testing

- **Radius Boundary Accuracy:** Seed shops at known distances (`2 km`, `9.9 km`, `10.1 km`, `25 km`) from a reference coordinate:
  - Default `10 km` search returns `2 km` and `9.9 km` shops sorted ascending by `distance_meters`; excludes `10.1 km` and `25 km`.
  - Expanding radius to `25 km` includes the `10.1 km` and `25 km` shops.
- **Geolocation Fallback:** Simulate browser geolocation permission denied -> UI immediately enables manual location selection and returns valid results.
- **Delivery Radius Enforcement:** Shop with `delivery_enabled = true` and `delivery_radius_km = 5` rejects delivery booking at `8 km` while allowing `pickup`.

---

## 8. Browser-Based End-to-End (E2E) Testing

**Tooling:** Automated browser runner (e.g., Playwright) against a seeded staging/local environment.
- **E2E-1 Provider Onboarding & Approval:** Provider registers -> submits application -> Admin logs in -> approves provider -> Provider creates shop -> Admin approves shop -> Provider adds physical vehicle with image.
- **E2E-2 Customer Discovery & Booking:** Customer searches with manual location (or mocked browser geolocation) -> filters radius -> selects vehicle -> chooses dates & pickup/delivery -> creates booking -> tracks `pending` status.
- **E2E-3 Booking Fulfillment Lifecycle:** Provider confirms booking -> marks `active` -> marks `completed` -> Customer sees `completed` status.
- **E2E-4 Concurrent Conflict UX:** Two browser contexts attempt to book the same vehicle simultaneously -> second context receives conflict feedback without crash.
- **E2E-5 Admin Complaint Resolution:** Customer files complaint -> Admin reviews and resolves -> Customer sees resolution notes.
