# Security, Permissions & Concurrency Control

## 1. Security Model Overview

The platform enforces **defense-in-depth** across three layers:
1. **Next.js Server Layer:** Validates Supabase Auth sessions, enforces role-based route/API guards, validates payloads, computes pricing server-side, and executes privileged operations using the Supabase Service Role only when required (e.g., webhooks, admin actions).
2. **PostgreSQL Row Level Security (RLS):** Every table in the `public` schema has RLS enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`). Even if a client queries Supabase directly with a user JWT, PostgreSQL enforces tenant/provider isolation and public visibility rules.
3. **Database Integrity Constraints:** Exclusion constraints (`EXCLUDE USING GIST`), foreign keys, and check constraints prevent double-booking and invalid state transitions regardless of application-level bugs.

---

## 2. Role & Permission Matrix

| Resource / Action | Public (Anon) | Customer | Provider | Administrator |
| :--- | :--- | :--- | :--- | :--- |
| **View approved shops & active vehicles** | Read | Read | Read | Read |
| **View unapproved/inactive shops & vehicles** | Denied | Denied | Own only | All |
| **Create / edit shops & vehicles** | Denied | Denied | Own only (after provider approval for public visibility) | Moderate/disable any |
| **Create booking** | Denied | Own bookings only | Denied (unless acting as customer on another shop) | Override/cancel |
| **View bookings** | Denied | Own bookings (`customer_id = auth.uid()`) | Own shops' bookings (`provider_id = own`) | All |
| **Transition booking status** | Denied | Cancel own (`pending`/`confirmed`) | Confirm, reject, start, complete, no-show, cancel own shops' bookings | Cancel any |
| **View payment records** | Denied | Own bookings' payments | Own shops' payments | All + reconcile/refund |
| **File & view complaints** | Denied | File on own booking; read own | Read/respond on own shops' bookings | Read & resolve all |
| **Verify providers / shops** | Denied | Denied | Denied | Approve / reject / suspend |
| **View `audit_logs` & `payment_webhook_events`** | Denied | Denied | Denied | Read only (append-only) |

---

## 3. Database-Level Row Level Security (RLS) Requirements

Helper security functions (defined with `SECURITY DEFINER` and `SET search_path = public`):
- `current_user_role() -> user_role`: Returns `profiles.role` for `auth.uid()`.
- `is_admin() -> boolean`: Returns `true` if `current_user_role() = 'admin'` and `is_suspended = false`.
- `current_provider_id() -> uuid`: Returns `providers.id` where `providers.user_id = auth.uid()`.

### Table-by-Table RLS Policies

1. **`profiles`**
   - `SELECT`: User can read own profile (`id = auth.uid()`); Admin can read all.
   - `UPDATE`: User can update own non-privileged fields (`full_name`, `phone`), **never** `role` or `is_suspended`; Admin can update any profile.
   - `INSERT` / `DELETE`: Managed via Auth trigger / Admin only.

2. **`providers`**
   - `SELECT`: Public/authenticated users see only `verification_status = 'approved' AND is_suspended = false` (restricted columns via public views/RPCs—never `tax_id` or `document_paths`); owning user sees own full row; Admin sees all.
   - `INSERT`: Authenticated user can insert one row with `user_id = auth.uid()` and `verification_status = 'pending'`.
   - `UPDATE`: Owning user can update business details only when `verification_status IN ('pending', 'rejected')` and cannot self-approve; Admin can update `verification_status`, `rejection_reason`, `is_suspended`.

3. **`rental_shops`**
   - `SELECT`: Public sees shops where `verification_status = 'approved' AND is_active = true` AND parent provider is `approved` and not suspended; owning provider (`provider_id = current_provider_id()`) sees all own shops; Admin sees all.
   - `INSERT`: Provider (`provider_id = current_provider_id()`) where parent provider is `approved` and not suspended; new shop forces `verification_status = 'pending'`.
   - `UPDATE`: Owning provider can update own shop details/delivery settings, **never** `verification_status`; Admin can update `verification_status` and `is_active`.
   - `DELETE`: Owning provider (only if no bookings exist) or Admin.

4. **`vehicles` & `vehicle_images` & `vehicle_blocks`**
   - `SELECT`: Public sees `vehicles` (and `vehicle_images`) where `vehicles.is_active = true AND is_moderated_disabled = false` and parent shop/provider are approved & active. `vehicle_blocks` are visible only to owning provider and Admin (public availability is exposed via sanitized RPC).
   - `INSERT` / `UPDATE` / `DELETE`: Strictly `provider_id = current_provider_id()` (and for `vehicles`, `shop_id` must belong to `current_provider_id()`). Providers cannot modify `is_moderated_disabled`. Admin can update `is_moderated_disabled`.

5. **`bookings` & `booking_status_history`**
   - `SELECT`: `customer_id = auth.uid()` OR `provider_id = current_provider_id()` OR `is_admin()`.
   - `INSERT`: Executed via `create_booking_atomic` RPC (`SECURITY DEFINER` or service role) validating `customer_id = auth.uid()` so pricing, status, and overlap checks cannot be bypassed.
   - `UPDATE`: Direct client `UPDATE` disabled; all status transitions go through validated server-side RPCs/Route Handlers checking actor role and allowed state machine transitions.

6. **`payments`**
   - `SELECT`: `customer_id = auth.uid()` OR `provider_id = current_provider_id()` OR `is_admin()`.
   - `INSERT` / `UPDATE`: Service role / server-only (Route Handlers, webhook processor, reconciliation). Clients can **never** directly update payment status.

7. **`payment_webhook_events` & `audit_logs`**
   - `SELECT`: Admin only (`is_admin()`).
   - `INSERT`: Service role / server-only.
   - `UPDATE` / `DELETE`: Denied for all users (immutable audit trail).

8. **`complaints`**
   - `SELECT`: `filed_by = auth.uid()` OR `against_provider_id = current_provider_id()` OR `is_admin()`.
   - `INSERT`: Authenticated user who is `customer_id` or `provider_id` on the referenced `booking_id`.
   - `UPDATE`: Admin only (`status`, `resolution_notes`, `resolved_by`, `resolved_at`).

---

## 4. Preventing Simultaneous Double-Booking

When two customers attempt to book the same physical vehicle for overlapping time windows at the exact same millisecond:

1. **Request Serialization (`SELECT ... FOR UPDATE`):**
   - `create_booking_atomic` begins a PostgreSQL transaction and locks the target row in `vehicles` (`SELECT id, shop_id, provider_id, ... FROM vehicles WHERE id = p_vehicle_id FOR UPDATE`).
   - Transaction B waits until Transaction A commits or rolls back.
2. **Block & Buffer Verification:**
   - Inside the lock, the RPC checks `vehicle_blocks` and existing `bookings` (including any configured turnaround buffer) for overlap with `tstzrange(p_start_time, p_end_time, '[)')`.
3. **Engine-Level Exclusion Constraint (`EXCLUDE USING GIST`):**
   - Even if a booking were inserted outside the RPC (e.g., via an admin script), the `bookings` table's `EXCLUDE USING GIST (vehicle_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE (status IN ('pending', 'confirmed', 'active'))` constraint guarantees PostgreSQL raises `23P01` (`exclusion_violation`).
4. **Outcome:**
   - Transaction A succeeds (`201 Created`).
   - Transaction B sees the newly committed booking (or hits `23P01`), rolls back cleanly, and returns `409 Conflict` (`BOOKING_CONFLICT`) to the second customer.

---

## 5. Storage & Secret Management

- **Supabase Service Role Key (`SUPABASE_SERVICE_ROLE_KEY`):** Used strictly on the server in Next.js Route Handlers (e.g., Razorpay webhooks, admin operations, signed URL generation). Never prefixed with `NEXT_PUBLIC_`.
- **Razorpay Secrets (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`):** Server-only environment variables on Vercel. Only `RAZORPAY_KEY_ID` is exposed to the client.
- **Storage Buckets:**
  - `vehicle-images`: Public read; write restricted to verified owner path `{provider_id}/...` via signed upload URLs.
  - `provider-documents`: Private bucket; no public URLs. Access granted only via short-lived (`60s`) signed URLs generated after verifying `is_admin()` or `user_id = auth.uid()`.
- **Suspended Accounts:** Middleware and API guards check `profiles.is_suspended = false` on authenticated requests so suspended users are immediately blocked from creating bookings or managing inventory.
