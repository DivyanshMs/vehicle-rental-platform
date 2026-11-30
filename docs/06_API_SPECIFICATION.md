# API Specification — Vehicle Rental Marketplace

## 1. General Conventions

- **Base Path:** `/api` (Next.js App Router Route Handlers)
- **Authentication:** Supabase Auth session (HTTP-only cookies or `Authorization: Bearer <jwt>`).
- **Content-Type:** `application/json` (except `multipart/form-data` or signed URL uploads for storage).
- **Standard Error Response:**
  ```json
  {
    "error": {
      "code": "BOOKING_CONFLICT",
      "message": "The selected vehicle is not available for the requested time window.",
      "details": {}
    }
  }
  ```
- **Common HTTP Status Codes:**
  - `200 OK` / `201 Created` — Success
  - `400 Bad Request` — Validation error
  - `401 Unauthorized` — Missing or invalid session
  - `403 Forbidden` — Authenticated but lacking role/ownership permission
  - `404 Not Found` — Resource does not exist or is hidden by ownership/visibility rules
  - `409 Conflict` — Double-booking / overlapping slot / duplicate webhook event
  - `500 Internal Server Error` — Unexpected server failure

---

## 2. Public & Discovery Endpoints

### `GET /api/shops/search`
Searches approved rental shops within a configurable radius using PostGIS `ST_DWithin` and sorts by `ST_Distance`.
- **Auth:** Public
- **Query Params:**
  - `lat` (number, required): Search latitude `[-90, 90]`
  - `lng` (number, required): Search longitude `[-180, 180]`
  - `radius_km` (number, optional, default `10`, range `[1, 100]`)
  - `start_time` (ISO-8601, optional): Filter for vehicles available in `[start_time, end_time)`
  - `end_time` (ISO-8601, optional)
  - `category` (string, optional): Vehicle category filter
  - `delivery_only` (boolean, optional)
  - `page`, `limit` (optional pagination)
- **Response (`200`):** List of approved shops with `distance_km`, `delivery_enabled`, `delivery_fee`, and summary of matching active vehicles.

### `GET /api/shops/[shopId]`
Returns public details of an approved, active shop and its active vehicles.
- **Auth:** Public
- **Response (`200`):** Shop metadata, operating hours, location, delivery config, and active vehicle list. Returns `404` if shop/provider is not approved or active.

### `GET /api/vehicles/[vehicleId]`
Returns full details, specifications, pricing, images, and parent shop info for an active vehicle.
- **Auth:** Public
- **Response (`200`):** Vehicle details. Returns `404` if vehicle/shop/provider is not approved/active.

### `GET /api/vehicles/[vehicleId]/availability`
Checks real-time availability and calculates estimated price for a requested `[start_time, end_time)`.
- **Auth:** Public
- **Query Params:** `start_time` (required), `end_time` (required), `fulfillment_type` (`pickup` | `delivery`, optional)
- **Response (`200`):** `{ "available": true, "pricing": { "base_amount": 1200, "delivery_fee": 100, "total_amount": 1300, "currency": "INR" } }` or `{ "available": false, "reason": "OVERLAPPING_BOOKING" }`.

---

## 3. Customer Endpoints

### `GET /api/bookings`
Lists bookings belonging to the authenticated customer.
- **Auth:** `customer` (or any authenticated user viewing their own customer bookings)
- **Query Params:** `status` (optional), `page`, `limit`

### `POST /api/bookings`
Atomically creates a booking for a specific physical vehicle via `create_booking_atomic` RPC.
- **Auth:** Authenticated (not suspended)
- **Request Body:**
  - `vehicle_id` (UUID, required)
  - `start_time` (ISO-8601, required)
  - `end_time` (ISO-8601, required)
  - `fulfillment_type` (`pickup` | `delivery`, required)
  - `delivery_address` (string, required if `delivery`)
  - `delivery_lat`, `delivery_lng` (numbers, optional)
- **Behavior:** Server locks `vehicles` row, validates approval/active status, checks `vehicle_blocks` and `bookings` overlap, validates shop operating hours and delivery eligibility, computes snapshotted pricing, inserts `bookings` + `payments` + `booking_status_history`.
- **Responses:** `201 Created` with booking & payment summary; `409 Conflict` if slot is already reserved or blocked.

### `GET /api/bookings/[bookingId]`
Returns full details, status history, and payment record for a booking owned by the customer (or provider/admin).
- **Auth:** Owner Customer, Owning Provider, or Admin

### `POST /api/bookings/[bookingId]/cancel`
Cancels a `pending` or `confirmed` booking by the customer.
- **Auth:** Owner Customer
- **Request Body:** `{ "reason": "string" }`
- **Behavior:** Transitions status to `cancelled_by_customer`, logs `booking_status_history`, releases vehicle slot immediately, and updates payment/refund eligibility.

### `POST /api/complaints`
Files a complaint linked to a booking.
- **Auth:** Customer (or Provider) involved in the booking
- **Request Body:** `{ "booking_id": "UUID", "category": "string", "subject": "string", "description": "string" }`

---

## 4. Payment Endpoints (Razorpay — Later Phase)

### `POST /api/payments/create-order`
Creates a Razorpay order server-side for an unpaid/initiated booking.
- **Auth:** Owner Customer
- **Request Body:** `{ "booking_id": "UUID" }`
- **Behavior:** Validates booking ownership and `pending` status, reads snapshotted `total_amount`, creates Razorpay order via server secret, stores `gateway_order_id` on `payments` (`status = 'initiated'`), returns `{ "order_id", "amount", "currency", "key_id" }`.

### `POST /api/payments/verify`
Verifies Razorpay Checkout signature server-side.
- **Auth:** Owner Customer
- **Request Body:** `{ "booking_id": "UUID", "razorpay_order_id": "string", "razorpay_payment_id": "string", "razorpay_signature": "string" }`
- **Behavior:** Verifies HMAC-SHA256 signature; updates `payments` to `paid` and records `paid_at`. Returns `400` on signature mismatch.

### `POST /api/webhooks/razorpay`
Receives asynchronous Razorpay webhook events.
- **Auth:** Public endpoint secured by `X-Razorpay-Signature` HMAC verification against raw request body.
- **Behavior:**
  1. Verify signature; return `401` if invalid.
  2. Insert `event_id` into `payment_webhook_events` (`UNIQUE (gateway, event_id)`). If duplicate, return `200 OK` immediately.
  3. Process `payment.captured`, `payment.failed`, `refund.processed` idempotently without regressing terminal payment states.

---

## 5. Provider Endpoints

All provider endpoints enforce `role IN ('provider', 'admin')` and scope queries/mutations strictly to `provider_id = current_provider.id`.

### `GET /api/provider/application` & `POST /api/provider/application`
- `GET`: Fetch current user's provider profile & verification status.
- `POST`: Register/submit provider application (sets `verification_status = 'pending'`; allows resubmission if `rejected`).

### `GET /api/provider/shops` & `POST /api/provider/shops`
- `GET`: List all shops owned by the provider.
- `POST`: Create a new rental shop (starts in `verification_status = 'pending'`; converts `latitude`/`longitude` to PostGIS `GEOGRAPHY(POINT, 4326)`).

### `PATCH /api/provider/shops/[shopId]`
Update shop details, operating hours, active status, or delivery configuration (`delivery_enabled`, `delivery_radius_km`, `delivery_fee`).

### `GET /api/provider/vehicles` & `POST /api/provider/vehicles`
- `GET`: List vehicles across provider's shops (filterable by `shop_id`).
- `POST`: Add a physical vehicle to an owned shop (`unit_identifier`, specs, `hourly_rate`, `daily_rate`).

### `PATCH /api/provider/vehicles/[vehicleId]` & `DELETE /api/provider/vehicles/[vehicleId]`
Update pricing, specs, or `is_active` toggle; soft-deactivate or delete if no bookings exist.

### `POST /api/provider/vehicles/[vehicleId]/images`
Generates a signed upload URL (or handles upload) to `vehicle-images` bucket and registers the `vehicle_images` record.

### `POST /api/provider/vehicles/[vehicleId]/blocks` & `DELETE /api/provider/vehicles/[vehicleId]/blocks/[blockId]`
Create or remove maintenance/manual unavailability windows for a physical vehicle.

### `GET /api/provider/bookings`
List bookings for all shops owned by the provider (filterable by `shop_id`, `status`, date range).

### `POST /api/provider/bookings/[bookingId]/transition`
Execute allowed provider lifecycle transitions (`confirm`, `reject`, `start` -> `active`, `complete` -> `completed`, `no_show`, `cancel`).

---

## 6. Administrator Endpoints

All admin endpoints require `role = 'admin'` and log every mutation to `audit_logs`.

### `GET /api/admin/users` & `PATCH /api/admin/users/[userId]`
List/search customers and providers; suspend or reactivate accounts.

### `GET /api/admin/providers` & `POST /api/admin/providers/[providerId]/verify`
Review pending provider applications; approve, reject (with `rejection_reason`), or suspend.

### `GET /api/admin/shops` & `POST /api/admin/shops/[shopId]/verify`
Verify/approve, reject, or suspend rental shops.

### `PATCH /api/admin/vehicles/[vehicleId]/moderate`
Enable/disable `is_moderated_disabled` on non-compliant vehicle listings.

### `GET /api/admin/bookings` & `POST /api/admin/bookings/[bookingId]/cancel`
View all marketplace bookings; perform administrative cancellation (`cancelled_by_admin`).

### `GET /api/admin/payments` & `POST /api/admin/payments/[paymentId]/reconcile`
View payment records, record manual adjustments/refunds, and trigger Razorpay reconciliation.

### `GET /api/admin/complaints` & `PATCH /api/admin/complaints/[complaintId]`
View complaints and update status (`under_review`, `resolved`, `closed`) with `resolution_notes`.
