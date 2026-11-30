# Database Design — Vehicle Rental Marketplace

## 1. Database Extensions & Conventions

- **Engine:** Supabase PostgreSQL (15+)
- **Required Extensions:**
  - `postgis` — Spatial data types (`GEOGRAPHY(POINT, 4326)`) and spatial functions (`ST_DWithin`, `ST_Distance`).
  - `btree_gist` — Enables `EXCLUDE USING GIST` combining scalar `UUID` equality (`vehicle_id WITH =`) with `tstzrange` overlap (`&&`).
  - `pgcrypto` — `gen_random_uuid()` for UUID primary keys.
- **Timestamp Convention:** All timestamps use `TIMESTAMPTZ` (UTC stored, formatted per client/shop timezone).
- **Monetary Convention:** Monetary amounts use `NUMERIC(12, 2)` alongside an explicit `currency` code (default `'INR'` or configurable), avoiding floating-point rounding errors.

---

## 2. Enumerated Status Definitions

### 2.1 User Roles (`user_role`)
- `customer`
- `provider`
- `admin`

### 2.2 Verification Statuses (`verification_status`) — Providers & Shops
- `pending` — Submitted and awaiting administrator review.
- `approved` — Verified by administrator; eligible for public visibility.
- `rejected` — Declined by administrator with `rejection_reason`; provider may edit and resubmit.
- `suspended` — Temporarily or permanently disabled by administrator.

### 2.3 Booking Statuses (`booking_status`)
- `pending` — Created, holding vehicle slot, awaiting confirmation/payment.
- `confirmed` — Accepted and scheduled for pickup/delivery.
- `active` — Vehicle handed over / delivered to customer.
- `completed` — Vehicle returned and rental closed.
- `cancelled_by_customer` — Cancelled by customer prior to handover.
- `cancelled_by_provider` — Rejected or cancelled by provider prior to handover.
- `cancelled_by_admin` — Cancelled by administrator.
- `no_show` — Customer failed to pick up / accept delivery within grace period.

### 2.4 Payment Statuses (`payment_status`)
- `unpaid` — Payment record initialized; no payment initiated yet.
- `initiated` — Gateway order created (`gateway_order_id` assigned), awaiting checkout completion.
- `authorized` — Payment authorized by gateway, pending capture (if two-step).
- `paid` — Payment captured and verified.
- `failed` — Payment attempt failed.
- `partially_refunded` — Partial refund processed.
- `refunded` — Full refund processed.

### 2.5 Complaint Statuses (`complaint_status`)
- `open`
- `under_review`
- `resolved`
- `closed`

---

## 3. Entity-Relationship Overview

```mermaid
erDiagram
    profiles ||--o| providers : "owns"
    profiles ||--o{ bookings : "places"
    profiles ||--o{ complaints : "files"
    providers ||--o{ rental_shops : "operates"
    rental_shops ||--o{ vehicles : "houses"
    vehicles ||--o{ vehicle_images : "has"
    vehicles ||--o{ vehicle_blocks : "has"
    vehicles ||--o{ bookings : "reserved_by"
    bookings ||--o{ booking_status_history : "logs"
    bookings ||--o{ payments : "has"
    bookings ||--o{ complaints : "referenced_by"
    payments ||--o{ payment_webhook_events : "updated_by"
```

---

## 4. Table Definitions

### 4.1 `profiles`
Extends Supabase `auth.users` with application role and profile metadata.

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK`, `FK -> auth.users(id) ON DELETE CASCADE` | Matches Supabase Auth UID |
| `role` | `user_role` | `NOT NULL DEFAULT 'customer'` | `customer`, `provider`, `admin` |
| `full_name` | `TEXT` | `NOT NULL` | Display / legal name |
| `email` | `TEXT` | `NOT NULL UNIQUE` | Synced from auth |
| `phone` | `TEXT` | `NULL` | Contact number |
| `is_suspended` | `BOOLEAN` | `NOT NULL DEFAULT false` | Admin account suspension flag |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.2 `providers`
Stores independent provider registrations and verification applications.

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `user_id` | `UUID` | `NOT NULL UNIQUE`, `FK -> profiles(id) ON DELETE CASCADE` | One provider entity per user |
| `business_name` | `TEXT` | `NOT NULL` | Registered business name |
| `business_email` | `TEXT` | `NOT NULL` | |
| `business_phone` | `TEXT` | `NOT NULL` | |
| `registration_number` | `TEXT` | `NULL` | Business/trade license number |
| `tax_id` | `TEXT` | `NULL` | Tax/GST identifier |
| `document_paths` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | Private Supabase Storage paths |
| `verification_status` | `verification_status` | `NOT NULL DEFAULT 'pending'` | `pending`, `approved`, `rejected`, `suspended` |
| `rejection_reason` | `TEXT` | `NULL` | Populated if rejected/suspended |
| `verified_by` | `UUID` | `NULL`, `FK -> profiles(id)` | Admin who reviewed |
| `verified_at` | `TIMESTAMPTZ` | `NULL` | |
| `is_suspended` | `BOOLEAN` | `NOT NULL DEFAULT false` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.3 `rental_shops`
Physical rental locations operated by a provider.

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `provider_id` | `UUID` | `NOT NULL`, `FK -> providers(id) ON DELETE CASCADE` | Owning provider |
| `name` | `TEXT` | `NOT NULL` | Shop/branch name |
| `description` | `TEXT` | `NULL` | |
| `phone` | `TEXT` | `NOT NULL` | Branch contact |
| `address_line` | `TEXT` | `NOT NULL` | Street address |
| `city` | `TEXT` | `NOT NULL` | |
| `state` | `TEXT` | `NOT NULL` | |
| `postal_code` | `TEXT` | `NOT NULL` | |
| `country` | `TEXT` | `NOT NULL` | |
| `location` | `GEOGRAPHY(POINT, 4326)` | `NOT NULL` | PostGIS spherical point `(lng, lat)` |
| `latitude` | `DOUBLE PRECISION` | `NOT NULL` | Explicit lat for fast serialization |
| `longitude` | `DOUBLE PRECISION` | `NOT NULL` | Explicit lng for fast serialization |
| `operating_hours` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | Per-day open/close times |
| `delivery_enabled` | `BOOLEAN` | `NOT NULL DEFAULT false` | Provider toggle |
| `delivery_radius_km` | `NUMERIC(5, 2)` | `NULL` | Max delivery distance if enabled |
| `delivery_fee` | `NUMERIC(10, 2)` | `NOT NULL DEFAULT 0.00` | Flat delivery fee |
| `verification_status` | `verification_status` | `NOT NULL DEFAULT 'pending'` | Admin verification |
| `rejection_reason` | `TEXT` | `NULL` | |
| `verified_by` | `UUID` | `NULL`, `FK -> profiles(id)` | |
| `verified_at` | `TIMESTAMPTZ` | `NULL` | |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | Provider operational toggle |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.4 `vehicles`
Individual physical vehicle inventory records.

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `shop_id` | `UUID` | `NOT NULL`, `FK -> rental_shops(id) ON DELETE CASCADE` | Assigned shop |
| `provider_id` | `UUID` | `NOT NULL`, `FK -> providers(id) ON DELETE CASCADE` | Denormalized for strict RLS isolation |
| `unit_identifier` | `TEXT` | `NOT NULL` | Physical license plate / VIN / unit code |
| `title` | `TEXT` | `NOT NULL` | Display title (e.g., "2024 Honda Activa 6G") |
| `category` | `TEXT` | `NOT NULL` | e.g., `car`, `suv`, `scooter`, `motorcycle` |
| `make` | `TEXT` | `NOT NULL` | |
| `model` | `TEXT` | `NOT NULL` | |
| `year` | `INTEGER` | `NOT NULL` | |
| `transmission` | `TEXT` | `NOT NULL` | `manual`, `automatic` |
| `fuel_type` | `TEXT` | `NOT NULL` | `petrol`, `diesel`, `electric`, `hybrid` |
| `seating_capacity` | `INTEGER` | `NOT NULL` | |
| `specs` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | Additional attributes (mileage, color, etc.) |
| `hourly_rate` | `NUMERIC(10, 2)` | `NULL CHECK (hourly_rate IS NULL OR hourly_rate >= 0)` | |
| `daily_rate` | `NUMERIC(10, 2)` | `NOT NULL CHECK (daily_rate > 0)` | |
| `currency` | `TEXT` | `NOT NULL DEFAULT 'INR'` | |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | Provider availability toggle |
| `is_moderated_disabled` | `BOOLEAN` | `NOT NULL DEFAULT false` | Admin moderation override |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

*Constraint:* `UNIQUE (shop_id, unit_identifier)` prevents duplicate physical unit records in the same shop.

---

### 4.5 `vehicle_images`

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `vehicle_id` | `UUID` | `NOT NULL`, `FK -> vehicles(id) ON DELETE CASCADE` | |
| `storage_path` | `TEXT` | `NOT NULL` | Path in `vehicle-images` bucket |
| `public_url` | `TEXT` | `NOT NULL` | |
| `display_order` | `INTEGER` | `NOT NULL DEFAULT 0` | |
| `is_primary` | `BOOLEAN` | `NOT NULL DEFAULT false` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.6 `vehicle_blocks`
Provider-created maintenance or offline unavailability windows per physical vehicle.

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `vehicle_id` | `UUID` | `NOT NULL`, `FK -> vehicles(id) ON DELETE CASCADE` | |
| `provider_id` | `UUID` | `NOT NULL`, `FK -> providers(id) ON DELETE CASCADE` | |
| `start_time` | `TIMESTAMPTZ` | `NOT NULL` | |
| `end_time` | `TIMESTAMPTZ` | `NOT NULL`, `CHECK (end_time > start_time)` | |
| `reason` | `TEXT` | `NULL` | e.g., "Scheduled Maintenance" |
| `created_by` | `UUID` | `NOT NULL`, `FK -> profiles(id)` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.7 `bookings`
Reservations bound to a single physical vehicle and time range.

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `booking_reference` | `TEXT` | `NOT NULL UNIQUE` | Human-readable code (e.g., `VRP-2026-000123`) |
| `customer_id` | `UUID` | `NOT NULL`, `FK -> profiles(id)` | |
| `vehicle_id` | `UUID` | `NOT NULL`, `FK -> vehicles(id)` | Physical unit reserved |
| `shop_id` | `UUID` | `NOT NULL`, `FK -> rental_shops(id)` | |
| `provider_id` | `UUID` | `NOT NULL`, `FK -> providers(id)` | |
| `start_time` | `TIMESTAMPTZ` | `NOT NULL` | |
| `end_time` | `TIMESTAMPTZ` | `NOT NULL`, `CHECK (end_time > start_time)` | |
| `fulfillment_type` | `TEXT` | `NOT NULL CHECK (fulfillment_type IN ('pickup', 'delivery'))` | |
| `delivery_address` | `TEXT` | `NULL` | Required when `fulfillment_type = 'delivery'` |
| `delivery_location` | `GEOGRAPHY(POINT, 4326)` | `NULL` | Optional geocoded delivery point |
| `base_amount` | `NUMERIC(12, 2)` | `NOT NULL` | Snapshotted rental charge |
| `delivery_fee` | `NUMERIC(10, 2)` | `NOT NULL DEFAULT 0.00` | Snapshotted delivery fee |
| `total_amount` | `NUMERIC(12, 2)` | `NOT NULL` | `base_amount + delivery_fee` |
| `currency` | `TEXT` | `NOT NULL DEFAULT 'INR'` | |
| `status` | `booking_status` | `NOT NULL DEFAULT 'pending'` | |
| `cancellation_reason` | `TEXT` | `NULL` | |
| `cancelled_by` | `UUID` | `NULL`, `FK -> profiles(id)` | |
| `cancelled_at` | `TIMESTAMPTZ` | `NULL` | |
| `confirmed_at` | `TIMESTAMPTZ` | `NULL` | |
| `started_at` | `TIMESTAMPTZ` | `NULL` | |
| `completed_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Critical Double-Booking Exclusion Constraint:**
- `EXCLUDE USING GIST (vehicle_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE (status IN ('pending', 'confirmed', 'active'))`
- Guarantees at the database engine level that no two active/pending/confirmed bookings can ever overlap for the same `vehicle_id`.

---

### 4.8 `booking_status_history`

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `booking_id` | `UUID` | `NOT NULL`, `FK -> bookings(id) ON DELETE CASCADE` | |
| `from_status` | `booking_status` | `NULL` | `NULL` on initial creation |
| `to_status` | `booking_status` | `NOT NULL` | |
| `changed_by` | `UUID` | `NOT NULL`, `FK -> profiles(id)` | |
| `note` | `TEXT` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.9 `payments`

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `booking_id` | `UUID` | `NOT NULL`, `FK -> bookings(id) ON DELETE CASCADE` | |
| `customer_id` | `UUID` | `NOT NULL`, `FK -> profiles(id)` | |
| `provider_id` | `UUID` | `NOT NULL`, `FK -> providers(id)` | |
| `amount` | `NUMERIC(12, 2)` | `NOT NULL CHECK (amount >= 0)` | Expected charge |
| `currency` | `TEXT` | `NOT NULL DEFAULT 'INR'` | |
| `payment_method` | `TEXT` | `NOT NULL DEFAULT 'online'` | `online`, `pay_at_pickup` |
| `status` | `payment_status` | `NOT NULL DEFAULT 'unpaid'` | |
| `gateway` | `TEXT` | `NOT NULL DEFAULT 'razorpay'` | |
| `gateway_order_id` | `TEXT` | `NULL UNIQUE` | Razorpay `order_id` |
| `gateway_payment_id` | `TEXT` | `NULL UNIQUE` | Razorpay `payment_id` |
| `refunded_amount` | `NUMERIC(12, 2)` | `NOT NULL DEFAULT 0.00` | |
| `paid_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.10 `payment_webhook_events`
Ensures idempotent webhook processing and full auditability for Razorpay events.

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `gateway` | `TEXT` | `NOT NULL DEFAULT 'razorpay'` | |
| `event_id` | `TEXT` | `NOT NULL` | Razorpay `x-razorpay-event-id` |
| `event_type` | `TEXT` | `NOT NULL` | e.g., `payment.captured` |
| `gateway_order_id` | `TEXT` | `NULL` | |
| `gateway_payment_id` | `TEXT` | `NULL` | |
| `payload` | `JSONB` | `NOT NULL` | Raw verified webhook JSON |
| `processing_status` | `TEXT` | `NOT NULL DEFAULT 'processed'` | `processed`, `ignored`, `failed` |
| `error_message` | `TEXT` | `NULL` | |
| `received_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

*Constraint:* `UNIQUE (gateway, event_id)` prevents duplicate event processing.

---

### 4.11 `complaints`

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `booking_id` | `UUID` | `NOT NULL`, `FK -> bookings(id)` | |
| `filed_by` | `UUID` | `NOT NULL`, `FK -> profiles(id)` | |
| `against_provider_id` | `UUID` | `NOT NULL`, `FK -> providers(id)` | |
| `category` | `TEXT` | `NOT NULL` | e.g., `vehicle_condition`, `delivery`, `billing` |
| `subject` | `TEXT` | `NOT NULL` | |
| `description` | `TEXT` | `NOT NULL` | |
| `status` | `complaint_status` | `NOT NULL DEFAULT 'open'` | |
| `resolution_notes` | `TEXT` | `NULL` | |
| `resolved_by` | `UUID` | `NULL`, `FK -> profiles(id)` | |
| `resolved_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

### 4.12 `audit_logs`

| Column | Data Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK DEFAULT gen_random_uuid()` | |
| `actor_id` | `UUID` | `NOT NULL`, `FK -> profiles(id)` | |
| `actor_role` | `user_role` | `NOT NULL` | |
| `action` | `TEXT` | `NOT NULL` | e.g., `provider.approved`, `booking.admin_cancelled` |
| `entity_type` | `TEXT` | `NOT NULL` | |
| `entity_id` | `UUID` | `NOT NULL` | |
| `metadata` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` | Before/after values, reason |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

---

## 5. Indexing Strategy

| Table | Index | Type | Purpose |
| :--- | :--- | :--- | :--- |
| `rental_shops` | `(location)` | `GIST` | Fast PostGIS `ST_DWithin` radius searches |
| `rental_shops` | `(provider_id)` | `B-Tree` | Provider shop lookup |
| `rental_shops` | `(verification_status, is_active)` | `B-Tree` | Public visibility filtering |
| `vehicles` | `(shop_id, is_active, is_moderated_disabled)` | `B-Tree` | Shop inventory & public listing |
| `vehicles` | `(provider_id)` | `B-Tree` | Provider isolation & RLS |
| `vehicle_blocks` | `(vehicle_id, tstzrange(start_time, end_time, '[)'))` | `GIST` | Fast block overlap checks |
| `bookings` | `(vehicle_id, tstzrange(start_time, end_time, '[)'))` | `GIST` (Exclusion) | Zero double-booking enforcement |
| `bookings` | `(customer_id, created_at DESC)` | `B-Tree` | Customer booking history |
| `bookings` | `(provider_id, status, start_time)` | `B-Tree` | Provider dashboard filtering |
| `payments` | `(booking_id)` | `B-Tree` | Booking payment lookup |
| `payments` | `(status, created_at)` | `B-Tree` | Reconciliation queries |
| `complaints` | `(status, created_at DESC)` | `B-Tree` | Admin complaint queue |

---

## 6. Vehicle Availability Rules Summary

A physical vehicle is considered **available for `[start_time, end_time)`** if and only if ALL of the following hold:
1. `providers.verification_status = 'approved'` AND `providers.is_suspended = false`
2. `rental_shops.verification_status = 'approved'` AND `rental_shops.is_active = true`
3. `vehicles.is_active = true` AND `vehicles.is_moderated_disabled = false`
4. No row in `bookings` for `vehicle_id` with `status IN ('pending', 'confirmed', 'active')` overlaps `[start_time, end_time)` (plus any configured turnaround buffer).
5. No row in `vehicle_blocks` for `vehicle_id` overlaps `[start_time, end_time)`.
6. `start_time` and `end_time` satisfy `end_time > start_time` and `start_time > now()`.
