# Development Order & Phased Roadmap

Each phase below is self-contained, builds on verified foundations from prior phases, and must pass its acceptance criteria and required tests before the next phase begins.

---

## Phase 1: Project Foundation, Auth & Database Schema

- **Objective:** Establish the Next.js App Router + TypeScript + Tailwind CSS project, Supabase PostgreSQL + PostGIS + Auth foundation, core database schema, and RLS policies.
- **Dependencies:** None (Phase 0 documentation complete).
- **Exact Modules to Develop:**
  - Next.js App Router project scaffold, Tailwind CSS theme, shared UI layout shell.
  - Supabase client/server helpers (`browser`, `server`, `service-role`).
  - Database migrations: extensions (`postgis`, `btree_gist`, `pgcrypto`), enums, all core tables (`profiles` through `audit_logs`), indexes, and `EXCLUDE USING GIST` booking constraint.
  - Auth pages (`/login`, `/register`, `/forgot-password`, `/auth/callback`) and `profiles` sync trigger.
  - Role-based middleware & session guards (`customer`, `provider`, `admin`, `is_suspended`).
- **Expected Output:** Running Next.js app connected to Supabase with working authentication, role guards, and verified database schema + RLS.
- **Acceptance Criteria:** Users can register, log in, reset passwords, and are routed based on role; suspended users are blocked; no client-side access to privileged tables.
- **Required Tests:** Unit tests for auth/role helpers; Database RLS security tests verifying `anon`, `customer`, `provider`, and `admin` isolation.

---

## Phase 2: Provider Onboarding, Admin Verification & Multi-Shop Management

- **Objective:** Enable providers to register independently, submit verification applications, and manage multiple rental shops, gated by administrator verification.
- **Dependencies:** Phase 1.
- **Exact Modules to Develop:**
  - Provider application APIs (`GET/POST /api/provider/application`) and private `provider-documents` storage upload/signed URL helpers.
  - Provider application UI (`/provider/application`) supporting rejection feedback & resubmission.
  - Admin verification APIs (`GET/POST /api/admin/providers/[id]/verify`, `GET/POST /api/admin/shops/[id]/verify`) with `audit_logs`.
  - Admin verification UI (`/admin/providers`, `/admin/shops`).
  - Provider multi-shop CRUD APIs (`/api/provider/shops`, `/api/provider/shops/[shopId]`) and UI (`/provider/shops`, `/provider/shops/[shopId]`) including Leaflet coordinate pin-picker, operating hours, and delivery configuration (`delivery_enabled`, `delivery_radius_km`, `delivery_fee`).
- **Expected Output:** End-to-end provider onboarding, admin approval workflow, and multi-shop management with PostGIS coordinates.
- **Acceptance Criteria:** Unapproved providers/shops cannot appear in public queries; approved providers can create and configure multiple shops; Provider A cannot access Provider B's shops.
- **Required Tests:** Integration tests for onboarding & approval flows; RLS IDOR tests across two providers; audit log verification tests.

---

## Phase 3: Physical Vehicle Inventory, Images & Availability Blocks

- **Objective:** Enable approved providers to manage unit-level physical vehicles, upload vehicle photographs, configure pricing, and create maintenance/offline blocks.
- **Dependencies:** Phase 2.
- **Exact Modules to Develop:**
  - Provider vehicle CRUD APIs (`/api/provider/vehicles`, `/api/provider/vehicles/[vehicleId]`) enforcing `UNIQUE (shop_id, unit_identifier)`.
  - Vehicle image upload API (`/api/provider/vehicles/[vehicleId]/images`) + `vehicle-images` Supabase Storage bucket integration.
  - Vehicle availability block APIs (`/api/provider/vehicles/[vehicleId]/blocks`).
  - Provider inventory UI (`/provider/vehicles`, `/provider/vehicles/[vehicleId]`) with image gallery manager and block calendar.
- **Expected Output:** Providers can populate each approved shop with individual physical vehicles, photos, pricing, and maintenance blocks.
- **Acceptance Criteria:** Each physical vehicle has its own inventory record; providers can toggle `is_active` and delivery settings; cross-provider vehicle edits are rejected.
- **Required Tests:** Integration tests for vehicle & block CRUD; RLS isolation tests on `vehicles`, `vehicle_images`, and `vehicle_blocks`; file upload validation unit tests.

---

## Phase 4: Location-Based Discovery (PostGIS + Leaflet) & Public Browsing

- **Objective:** Deliver public location-based shop and vehicle search using browser geolocation, manual location selection, PostGIS radius filtering, and Leaflet maps.
- **Dependencies:** Phase 3.
- **Exact Modules to Develop:**
  - PostGIS RPC `search_nearby_shops` (`ST_DWithin`, `ST_Distance`, default `10 km` radius, configurable `[1, 100] km`, public visibility gating, optional date-window availability filter).
  - Public APIs: `GET /api/shops/search`, `GET /api/shops/[shopId]`, `GET /api/vehicles/[vehicleId]`, `GET /api/vehicles/[vehicleId]/availability`.
  - Shared UI components: `LocationSearchBar` (geolocation + manual fallback), `ShopMap` (Leaflet), `VehicleCard`, `DateTimeRangePicker`.
  - Public pages: `/`, `/search`, `/shops/[shopId]`, `/vehicles/[vehicleId]` with responsive map/list views, loading skeletons, and empty states.
- **Expected Output:** Customers can discover nearby approved shops within a configurable radius (`10 km` default), view active vehicles, and check live availability and pricing.
- **Acceptance Criteria:** Geolocation denial gracefully falls back to manual selection; only approved providers/shops and active non-moderated vehicles appear; results sort by distance ascending.
- **Required Tests:** PostGIS radius boundary & sorting tests; visibility gating integration tests; unit tests for pricing/availability calculation; E2E discovery test.

---

## Phase 5: Atomic Booking Engine & Lifecycle Management

- **Objective:** Implement double-booking-proof booking creation, pickup/delivery selection, customer tracking, and provider booking fulfillment.
- **Dependencies:** Phase 4.
- **Exact Modules to Develop:**
  - PostgreSQL RPC `create_booking_atomic` (`SELECT ... FOR UPDATE` + `vehicle_blocks` check + `EXCLUDE USING GIST` + snapshotted pricing + initial `payments` & `booking_status_history` rows).
  - Customer booking APIs (`GET/POST /api/bookings`, `GET /api/bookings/[id]`, `POST /api/bookings/[id]/cancel`) and Customer Dashboard UI (`/dashboard/bookings`, `/dashboard/bookings/[id]`).
  - Provider booking APIs (`GET /api/provider/bookings`, `POST /api/provider/bookings/[id]/transition`) and Provider Fulfillment UI (`/provider/bookings`).
  - Pending booking expiration job (cron/cleanup) to release unconfirmed holds.
- **Expected Output:** Complete booking lifecycle from creation (`pending`) through confirmation, handover (`active`), completion (`completed`), or cancellation/no-show.
- **Acceptance Criteria:** Concurrent requests for the same vehicle result in `1` success and `409 Conflict` for others; cancellations immediately release the slot; delivery bookings validate shop delivery eligibility.
- **Required Tests:** Unit tests for booking state machine; parallel concurrency booking conflict tests; E2E booking & fulfillment lifecycle tests.

---

## Phase 6: Admin Governance, Complaints & Operational Oversight

- **Objective:** Complete administrator tools for user management, vehicle listing moderation, booking/payment oversight, and complaint/cancellation resolution.
- **Dependencies:** Phase 5.
- **Exact Modules to Develop:**
  - Admin user management (`GET/PATCH /api/admin/users`, `/admin/users`).
  - Admin vehicle moderation (`PATCH /api/admin/vehicles/[id]/moderate`, `/admin/vehicles`).
  - Admin booking & payment oversight (`GET /api/admin/bookings`, `POST /api/admin/bookings/[id]/cancel`, `GET /api/admin/payments`, `/admin/bookings`, `/admin/payments`).
  - Complaints system (`POST /api/complaints`, `GET/PATCH /api/admin/complaints`, `/dashboard/complaints`, `/admin/complaints`).
- **Expected Output:** Full administrative control over marketplace trust, moderation, disputes, and audit logging.
- **Acceptance Criteria:** Every admin action writes to `audit_logs`; suspended users cannot book or operate shops; moderated vehicles disappear from public search immediately.
- **Required Tests:** Integration tests for admin moderation, cancellation, and complaint workflows; RLS tests verifying non-admins cannot access admin endpoints or `audit_logs`.

---

## Phase 7: Razorpay Payment Integration, Webhooks & Reconciliation

- **Objective:** Integrate Razorpay for online booking payments with server-side order creation, HMAC verification, idempotent webhooks, and automated reconciliation.
- **Dependencies:** Phase 5 & Phase 6 (payment schema & admin payment views already in place).
- **Exact Modules to Develop:**
  - Razorpay server SDK/client wrapper (using server-only secrets).
  - Order creation & checkout verification endpoints (`POST /api/payments/create-order`, `POST /api/payments/verify`).
  - Idempotent webhook handler (`POST /api/webhooks/razorpay`) writing to `payment_webhook_events`.
  - Reconciliation service & endpoints (`POST /api/admin/payments/[id]/reconcile` + Vercel Cron job).
  - Customer checkout & payment status UI updates.
- **Expected Output:** Secure, auditable online payment processing in Razorpay Test/Live modes.
- **Acceptance Criteria:** Client cannot tamper with payment amounts; duplicate webhooks are idempotently ignored; missed callbacks are recovered by reconciliation.
- **Required Tests:** Unit tests for HMAC verification; integration tests for duplicate/out-of-order webhooks and reconciliation; Razorpay Test Mode E2E checkout test.

---

## Phase 8: End-to-End Hardening, Performance & Production Launch

- **Objective:** Perform full-system security review, E2E regression testing, performance tuning, and production deployment to Vercel + Supabase.
- **Dependencies:** Phases 1–7.
- **Exact Modules to Develop:**
  - Full Playwright E2E test suite covering all critical user journeys.
  - Database query/index tuning (`EXPLAIN ANALYZE` on PostGIS search and booking queries).
  - Production environment setup on Vercel & Supabase per [10_DEPLOYMENT_GUIDE.md](file:///d:/AI-Projects/vehicle-rental-platform/docs/10_DEPLOYMENT_GUIDE.md).
- **Expected Output:** Production-ready deployment passing all automated tests and pre-release checklist.
- **Acceptance Criteria:** 100% of E2E, RLS, concurrency, and payment tests pass on Staging; production deployment verified with monitoring and rollback readiness.
- **Required Tests:** Full automated test suite (Unit + Integration + RLS + Concurrency + Location + Payment + Browser E2E).
