# Strada Design Implementation Plan — RentLocal Comparison & Rollout

> **Important:** This is a **visual identity upgrade only** on the existing Next.js 16 + TypeScript + Tailwind CSS v4 + Supabase application. No packages will be installed, and all authentication, RBAC, PostGIS search, atomic booking RPCs, RLS policies, and state-machine logic remain untouched.

---

## 1. Current vs. Strada Visual Gap Analysis

| Dimension | Current RentLocal (`globals.css` & `ui/*`) | Strada Stitch Design System |
| --- | --- | --- |
| **Font Family** | `Geist` + `Geist Mono` (`src/app/layout.tsx`) | `DM Sans` (`next/font/google`) + `tabular-nums` for numbers/pricing |
| **Canvas & Surface** | `#f8fafc` Slate canvas, `#ffffff` surface, `#e2e8f0` border | `#F8F8F8` warm off-white canvas, `#FFFFFF` surface, `#E4E4E2` hairline border |
| **Primary & Accent** | `#1d4ed8` Blue primary (no dedicated accent) | `#292928` Deep Charcoal primary + `#C3F832` Strategic Lime accent (`#292928` text) |
| **Typography & Muted** | `#0f172a` foreground, `#64748b` muted | `#292928` foreground, `#5C5C5A` secondary, `#737370` placeholder/outline |
| **Border Radius** | `rounded-lg` (`8px`) buttons/inputs, `rounded-xl` (`12px`) cards, `rounded-full` badges | `6px` (`rounded-md`/custom) buttons & inputs, `8px` (`rounded-lg`) cards, `4px` (`rounded-sm`) rectangular badges & photo frames |
| **Shadows** | `shadow-sm` on primary buttons, `shadow-xs` on cards | Flat `#FFFFFF` + `1px solid #E4E4E2` (zero default shadow); `0 8px 24px rgba(41,41,40,0.08)` on modals/dropdowns only |
| **Icons** | Inline SVGs | Material Symbols Outlined (or matching crisp `1.5px`/`400`-weight SVGs / Google font icon class without adding npm packages) |

---

## 2. Component & Page Audit

### A. Components That Can Be Reused (Minimal or Token-Only Changes)
Because `src/app/globals.css` defines semantic CSS variables (`--background`, `--foreground`, `--surface`, `--border`, `--primary`, `--muted`, `--danger`, `--success`, `--warning`), updating those tokens automatically restyles most structural components:
- `src/components/ui/dialog.tsx` — structure & accessibility are solid; update border/shadow to Strada modal elevation.
- `src/components/shared/empty-state.tsx` — structure is reusable; update typography/action copy and icon framing.
- `src/components/shared/logout-button.tsx`, `src/components/customer/cancel-booking-button.tsx`, `src/components/provider/delete-vehicle-button.tsx` — logic & props remain identical; inherit updated `Button` variants.
- `src/components/customer/shop-discovery-map.tsx` & `shop-discovery-map-inner.tsx` — Leaflet map logic stays untouched; only container border/radius updates.
- `src/components/shared/location-pin-picker.tsx` & `location-pin-picker-inner.tsx` — untouched map logic.
- `src/components/provider/document-uploader.tsx`, `vehicle-image-manager.tsx`, `vehicle-blocks-manager.tsx` — keep all upload/validation/RPC logic; inherit updated `Input`/`Button`/`Card` styles.

### B. Components That Need Visual Updates
- **`src/app/globals.css` & `src/app/layout.tsx`:**
  - Switch `Geist` to `DM_Sans` from `next/font/google` (zero new packages needed).
  - Replace Slate/Blue CSS variables with Strada tokens (`#F8F8F8`, `#FFFFFF`, `#292928`, `#C3F832` `--accent`, `#E4E4E2`, `#5C5C5A`, `#15803D`, `#B45309`, `#BA1A1A`).
- **`src/components/ui/button.tsx`:**
  - Add `"accent"` variant (`bg-accent text-on-accent hover:brightness-95`).
  - Update radius from `rounded-lg` (`8px`) to `6px` (`rounded-[6px]`), remove `shadow-sm`, and use `font-semibold` (`label-lg`) with `120ms` transition.
- **`src/components/ui/card.tsx`:**
  - Flat `#FFFFFF` with `1px solid #E4E4E2`, `8px` (`rounded-lg`) radius, zero default shadow.
- **`src/components/ui/badge.tsx`:**
  - Replace `rounded-full` pills with `4px` (`rounded-sm`) rectangular status tags + optional `6px` status dot, using Strada semantic container tokens (`#DCFCE7`/`#14532D`, `#FEF3C7`/`#78350F`, `#FFDAD6`/`#93000A`).
- **`src/components/ui/input.tsx`:**
  - Update to `6px` radius, `1px solid #E4E4E2`, `#292928` focus ring.
- **`src/components/shared/top-navbar.tsx`, `brand-logo.tsx`, `dashboard-shell.tsx`:**
  - Flat `64px` `#FFFFFF` top bar with `1px solid #E4E4E2` bottom border, `500`-weight nav links, crisp `#292928` active underline / `#C3F832` dot indicator, and Strada sidebar styling for Provider/Admin shells.

### C. Pages That Need Redesign (Layout & Visual Hierarchy)
1. **Customer Homepage (`src/app/(public)/page.tsx`):**
   - Adopt Strada editorial hero (`40px` desktop / `30px` mobile DM Sans), unified segmented search bar (`Location · Pickup/Return · Category` + `#C3F832` Search CTA), category strip, and clean feature/marketplace sections.
2. **Explore / Search Page (`src/app/(public)/search/page.tsx` & `src/components/customer/discovery-view.tsx`):**
   - Compact segmented filter bar, `#292928` active category tabs, `16:10` `rounded-sm` vehicle photo cards with `tabular-nums` pricing and distance, distinct horizontal shop rows, and responsive desktop split-pane / mobile List-Map toggle.
3. **Vehicle Detail Page (`src/app/(public)/vehicles/[vehicleId]/page.tsx` & `vehicle-availability-checker.tsx`):**
   - Gallery with active thumbnail border, structured spec grid, and sticky `#FFFFFF` booking/pricing summary panel with `#C3F832` `Book Now` CTA.
4. **Auth Pages (`login`, `register`, `forgot-password`, `reset-password`):**
   - Visual alignment to Strada `#F8F8F8` canvas + `#FFFFFF` `1px`-bordered auth card + `#292928` primary CTA (keep all existing `LoginForm`/`RegisterForm` redirect logic untouched).
5. **Customer My Bookings (`src/app/(customer)/dashboard/bookings/page.tsx` & `[bookingId]/page.tsx`):**
   - Editorial booking list cards with `4px` status tags, `tabular-nums` dates/totals, and clean detail breakdown.
6. **Provider Portal (`src/app/provider/page.tsx`, `vehicles`, `bookings`, `shops`, `application`) & Admin Console (`src/app/admin/*`):**
   - KPI summary strip (`tabular-nums`), `#C3F832` `+ Add Vehicle` primary CTA, `#F8F8F8` table headers with `1px` row dividers, and compact inline action buttons.

### D. Existing Functionality That Must Remain Untouched
- **Auth & RBAC:** `src/lib/auth/guards.ts`, `src/lib/auth/session.ts`, `src/proxy.ts`, `/api/auth/logout`, role-based login redirects, and auth-aware public navbar session state.
- **Database & RLS:** All files in `supabase/migrations/`, PostGIS `search_nearby_shops` RPC, `create_booking_atomic` RPC, `bookings_no_overlapping_active_windows` exclusion constraint, and all `guard_*` triggers.
- **API Routes & Validation:** All `src/app/api/**` handlers and `src/lib/validation/**`.
- **State Machine & Formatting:** `src/lib/booking/state-machine.ts`, `src/lib/booking/provider-bookings.ts`, and `src/lib/format.ts` (`formatCurrency`, `formatDistanceKm`, `formatDateTime`).

---

## 3. Phased Rollout Plan (Awaiting Review)

1. **Phase A — Design Tokens & Core UI Primitives:** Update `src/app/layout.tsx` (`DM_Sans`), `src/app/globals.css` (Strada tokens), and `src/components/ui/{button,card,badge,input,dialog}.tsx`.
2. **Phase B — Navigation & Portal Shells:** Update `top-navbar.tsx`, `brand-logo.tsx`, `dashboard-shell.tsx`, `(public)/layout.tsx`, `customer-navbar.tsx`, `provider-shell.tsx`, `admin-shell.tsx`, and `not-found.tsx`.
3. **Phase C — Public Discovery & Booking Experience:** Redesign `(public)/page.tsx`, `discovery-view.tsx`, `vehicles/[vehicleId]/page.tsx`, `vehicle-availability-checker.tsx`, and auth pages.
4. **Phase D — Customer, Provider & Admin Portals + Verification:** Update `dashboard/bookings`, `provider/*`, `provider-bookings-list.tsx`, and `admin/*`; run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, and live desktop (`1280px`) + mobile (`390px`/`375px`) browser verification.
