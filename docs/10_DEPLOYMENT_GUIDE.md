# Deployment Guide — Vehicle Rental Marketplace

## 1. Environments

| Environment | Hosting | Database & Auth | Purpose |
| :--- | :--- | :--- | :--- |
| **Local** | Next.js Dev Server | Supabase Local CLI (Docker) or dedicated Dev Project | Active development & unit/integration testing |
| **Preview / Staging** | Vercel Preview Deployments | Dedicated Supabase Staging Project | PR verification, E2E tests, Razorpay Test Mode |
| **Production** | Vercel Production | Dedicated Supabase Production Project | Live customer, provider, and admin traffic |

*Rule:* Never point Preview or Local environments to the Production Supabase project.

---

## 2. Supabase Project Setup

### 2.1 PostgreSQL Extensions
Enable the following extensions before running schema migrations:
- `postgis` (geospatial types & radius search)
- `btree_gist` (booking overlap `EXCLUDE USING GIST` constraint)
- `pgcrypto` (`gen_random_uuid()`)

### 2.2 Schema & RLS Migrations
- Apply versioned SQL migrations in order (extensions -> enums -> tables -> indexes/constraints -> RPC functions -> RLS policies).
- Verify RLS is enabled on **all** tables in `public` and that no table is left with unrestricted `anon`/`authenticated` write access.

### 2.3 Supabase Auth Configuration
- Enable Email/Password provider.
- Configure Site URL and Redirect URLs to match Vercel Production and Preview domains (e.g., `https://<domain>/auth/callback`).
- Configure email templates (verification, password reset) with production branding.
- Bootstrap the initial Administrator account securely via server-side seed/script (never via public registration).

### 2.4 Supabase Storage Buckets
1. **`vehicle-images`:**
   - Public read enabled.
   - Upload/delete restricted to authenticated providers for their own `{provider_id}/...` paths.
   - Enforce MIME type (`image/jpeg`, `image/png`, `image/webp`) and file size limits (`5 MB`).
2. **`provider-documents`:**
   - Public read **disabled** (private bucket).
   - Access strictly via short-lived signed URLs generated server-side for the owning provider or an administrator.

---

## 3. Vercel Deployment Setup

### 3.1 Build & Runtime Configuration
- **Framework Preset:** Next.js (App Router)
- **Node.js Version:** LTS (e.g., `20.x`)
- **Build Command:** `npm run build` (runs TypeScript typecheck + Next.js production build)

### 3.2 Environment Variables

**Public Variables (Safe for Client Bundle):**
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anonymous/publishable key
- `NEXT_PUBLIC_APP_URL` — Canonical application URL
- `NEXT_PUBLIC_RAZORPAY_KEY_ID` — Razorpay public key ID (added in payment phase)

**Server-Only Variables (Never prefix with `NEXT_PUBLIC_`):**
- `SUPABASE_SERVICE_ROLE_KEY` — Privileged server key for admin/webhook/RPC operations
- `RAZORPAY_KEY_SECRET` — Razorpay API secret (added in payment phase)
- `RAZORPAY_WEBHOOK_SECRET` — Razorpay webhook HMAC secret (added in payment phase)
- `CRON_SECRET` — Bearer token authenticating Vercel Cron endpoints

### 3.3 Scheduled Jobs (Vercel Cron)
Configure `vercel.json` crons (once booking expiration & payment reconciliation phases are active):
- **Pending Booking Expiration:** Runs every `5–15 minutes` to expire stale `pending` bookings past timeout and release vehicle slots.
- **Payment Reconciliation:** Runs every `15 minutes` (or hourly) to reconcile `initiated` payments older than `15 minutes` against Razorpay's API.

---

## 4. Razorpay Webhook Configuration (Payment Phase)

1. In Razorpay Dashboard (Test Mode for Staging, Live Mode for Production), register webhook URL:
   - `https://<domain>/api/webhooks/razorpay`
2. Subscribe to events: `payment.captured`, `payment.failed`, `refund.processed`.
3. Store the generated Webhook Secret in Vercel's `RAZORPAY_WEBHOOK_SECRET` environment variable.

---

## 5. Pre-Release Checklist & Rollback

### Pre-Release Checklist
- [ ] All migrations applied cleanly on target Supabase project.
- [ ] RLS security test suite passes against target schema.
- [ ] Booking concurrency test (`10` parallel requests -> `1` success, `9` conflicts) passes.
- [ ] PostGIS `10 km` radius search & distance sorting verified.
- [ ] All server-only secrets verified absent from client bundles.
- [ ] Initial Admin account verified; public registration cannot assign `admin` role.

### Rollback Strategy
- **Application Rollback:** Use Vercel Instant Rollback to revert to the previous immutable deployment.
- **Database Rollback:** Maintain backward-compatible migrations (additive changes before destructive ones) and take an automated Supabase point-in-time / pre-deployment backup before applying production schema changes.
