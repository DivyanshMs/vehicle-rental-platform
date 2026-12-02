# Strada Design Screens — Stitch Inventory (`Vehicle Rental Marketplace`)

All **32 screens** (16 Desktop `1280px` + 16 Mobile `390px` pairs) from Google Stitch project `projects/6479288718561904587`.

---

## 1. Public Discovery & Vehicle Flow

| Screen Pair | Desktop Node (`1280px`) | Mobile Node (`390px`) | Existing Next.js Route | Key Layout & Visual Patterns |
| --- | --- | --- | --- | --- |
| **Customer Homepage** | `node_13191713749665618080` (`1280×2469`) | `node_10341028629201869350` (`390×3195`) | `src/app/(public)/page.tsx` | Editorial hero (`40px` DM Sans), unified segmented search bar (Location · Dates · Category + `#C3F832` Search button), category strip, featured vehicles & nearby shops, trust/value section |
| **Vehicle Search Results** | `node_18237721727828093517` (`1280×1127`) | `node_7508679666532933776` (`390×1331`) | `src/app/(public)/search/page.tsx` | Compact top search bar, horizontal category chips (`#292928` active), price/radius/delivery filters, split List + Map on desktop, List/Map toggle on mobile |
| **Vehicle Details** | `node_12190924664269247739` (`1280×1797`) | `node_16776844697775370997` (`390×1394`) | `src/app/(public)/vehicles/[vehicleId]/page.tsx` | Multi-photo gallery with thumbnail selector, specs grid (`cc`/transmission/fuel/seats), shop info card, sticky `#FFFFFF` availability & pricing panel with `#C3F832` `Book Now` CTA |
| **Booking Checkout** | `node_4669545542481478904` (`1280×1024`) | `node_5198374075699929637` (`390×910`) | *(Future Phase 8 / integrated in Vehicle Availability + Booking Detail)* | Two-column checkout: Pickup/Delivery selection & address on left, itemized price breakdown & payment CTA on right |

---

## 2. Authentication & Account Verification

| Screen Pair | Desktop Node (`1280px`) | Mobile Node (`390px`) | Existing Next.js Route | Key Layout & Visual Patterns |
| --- | --- | --- | --- | --- |
| **Customer Login** | `node_3318435128038654243` (`1280×1024`) | `node_11531604217181594272` (`390×884`) | `src/app/(public)/login/page.tsx` | Centered `#FFFFFF` card (`1px #E4E4E2`, `8px` radius) on `#F8F8F8`, clean `6px`-radius inputs, `#292928` full-width submit button |
| **Customer Registration** | `node_7791338568239452602` (`1280×1024`) | `node_13875455892310943252` (`390×884`) | `src/app/(public)/register/page.tsx` | Matching auth card with Full Name, Email, Password, and Provider registration cross-link |
| **Forgot Password** | `node_18118224539627994884` (`1280×1024`) | `node_5275680641230805444` (`390×884`) | `src/app/(public)/forgot-password/page.tsx` | Single-field email reset request card with back-to-login link |
| **Password Reset** | `node_15357520087691061834` (`1280×1024`) | `node_15268259288011490423` (`390×884`) | `src/app/(public)/reset-password/page.tsx` | New password + confirmation card with validation helper text |
| **Email Verification** | `node_15813754118723877294` (`1280×1024`) | `node_16139514226342535004` (`390×884`) | `src/app/auth/callback/route.ts` | Confirmation / verification status card with primary CTA to continue |

---

## 3. Customer Portal

| Screen Pair | Desktop Node (`1280px`) | Mobile Node (`390px`) | Existing Next.js Route | Key Layout & Visual Patterns |
| --- | --- | --- | --- | --- |
| **Customer My Bookings** | `node_8483499244230791307` (`1280×1024`) | `node_6297699995254779781` (`390×1072`) | `src/app/(customer)/dashboard/bookings/page.tsx` | Status filter tabs, horizontal booking rows/cards with vehicle thumbnail, `4px` status tags with dot indicator, `tabular-nums` dates & totals, `View Details` action |
| **Customer Profile & Settings** | `node_17767538930945853701` (`1280×1294`) | `node_18144016617695797001` (`390×1135`) | *(Planned `/dashboard/profile`)* | Clean profile form card (`Full Name`, `Phone`, `Email`) with hairline section dividers |

---

## 4. Provider Portal

| Screen Pair | Desktop Node (`1280px`) | Mobile Node (`390px`) | Existing Next.js Route | Key Layout & Visual Patterns |
| --- | --- | --- | --- | --- |
| **Provider Application** | `node_11681514236706327171` (`1280×1024`) | `node_12017904633024476398` (`390×884`) | `src/app/provider/application/page.tsx` & `src/app/(public)/become-a-provider/page.tsx` | Structured multi-section application form + private document upload status + verification status banner |
| **Provider Dashboard** | `node_6845746380392702022` (`1280×1113`) | `node_8091089163500197401` (`390×1396`) | `src/app/provider/page.tsx` | Sidebar layout, KPI stat row (`tabular-nums`), `#C3F832` `+ Add Vehicle` quick action, compact fleet/booking overview |
| **Provider Vehicle Management** | `node_8829279602833130733` (`1280×1024`) | `node_4723070436154444092` (`390×938`) | `src/app/provider/vehicles/page.tsx` & `[vehicleId]/page.tsx` | Fleet table / compact cards (`h-32` `rounded-sm` images), active/maintenance status tags, inline edit & block actions |
| **Provider Booking Management** | `node_10275585575382618426` (`1280×1024`) | `node_8506547067624662580` (`390×1012`) | `src/app/provider/bookings/page.tsx` | Status tabs, `#FFFFFF` booking table/list with `1px` dividers, customer handover details, compact `Accept` / `Reject` / `Handover` / `Complete` actions |

---

## 5. Admin Console

| Screen Pair | Desktop Node (`1280px`) | Mobile Node (`390px`) | Existing Next.js Route | Key Layout & Visual Patterns |
| --- | --- | --- | --- | --- |
| **Admin Dashboard** | `node_6155845206196899420` (`1280×1076`) | `node_2222170264444508653` (`390×1066`) | `src/app/admin/page.tsx`, `/admin/providers`, `/admin/shops` | Admin sidebar, verification queue metrics (`tabular-nums`), `#FFFFFF` approval tables with `Approve` / `Reject` / `Suspend` inline actions |
