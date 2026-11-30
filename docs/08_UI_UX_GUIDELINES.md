# UI/UX Guidelines — Vehicle Rental Marketplace

## 1. Design Principles

- **Mobile-First & Responsive:** Built with Tailwind CSS (`sm`, `md`, `lg`, `xl` breakpoints) so customers can search and book effortlessly on mobile, while providers and admins have dense, productive desktop dashboards.
- **Location-First Clarity:** Always make the active search location and radius (`10 km` default) visible and editable without losing context.
- **Transparent Availability & Pricing:** Show real-time availability, exact pickup/delivery options, and itemized pricing before the user commits to a booking.
- **Explicit State Communication:** Every entity (provider, shop, vehicle, booking, payment, complaint) uses consistent status badges and clear next-action cues.

---

## 2. Complete Page Structure & Navigation

### 2.1 Public Customer Application

**Navigation:** Sticky top navbar with Brand Logo, Location/Radius summary pill, "Explore Vehicles", "Become a Provider", and Auth/Account menu (`Login / Register` or `My Bookings / Profile`).

| Route | Purpose | Key Sections |
| :--- | :--- | :--- |
| `/` | Landing & Location Search | Hero with quick geolocation/manual location bar, radius selector (`10 km` default), date/time picker, featured categories. |
| `/search` | Shop & Vehicle Discovery | Top filter bar (location, radius, dates, category, delivery toggle); split-screen Leaflet map + shop/vehicle results list (toggles to List/Map tabs on mobile). |
| `/shops/[shopId]` | Public Shop Profile | Shop header, address, distance, operating hours, delivery badge/fee, embedded Leaflet mini-map, grid of active vehicles at this shop. |
| `/vehicles/[vehicleId]` | Vehicle Detail & Booking | Photo gallery, specifications, hourly/daily rates, shop summary, DateTimeRangePicker, Pickup vs. Delivery selector, live price breakdown, "Book Now" CTA. |
| `/login`, `/register`, `/forgot-password` | Authentication | Supabase Auth email/password forms, role-aware redirect after login. |
| `/become-a-provider` | Provider Entry | Overview of provider benefits + CTA to register/submit provider application. |

### 2.2 Customer Dashboard

**Navigation:** Top navbar + secondary tab bar / sidebar on `/dashboard/*`.

| Route | Purpose | Key Sections |
| :--- | :--- | :--- |
| `/dashboard/bookings` | My Bookings | Filter tabs (`Upcoming`, `Active`, `Past`, `Cancelled`), booking cards with reference, vehicle thumbnail, dates, fulfillment type, and status badge. |
| `/dashboard/bookings/[id]` | Booking Detail & Tracking | Visual booking lifecycle timeline, shop/delivery details, itemized payment status, "Cancel Booking" button (when eligible), "File Complaint" button. |
| `/dashboard/complaints` | My Complaints | List of submitted complaints and current resolution status. |
| `/dashboard/profile` | Account Settings | Edit name/phone, view email, password change link. |

### 2.3 Provider Dashboard

**Navigation:** Collapsible left sidebar (mobile drawer) with Shop/Provider status banner at top.

| Route | Purpose | Key Sections |
| :--- | :--- | :--- |
| `/provider/application` | Onboarding & Verification | Application form (business info, tax/reg IDs, document upload to `provider-documents`), status banner (`Pending`, `Approved`, `Rejected` with reason + resubmit). |
| `/provider` | Provider Overview | KPI summary (pending bookings, active rentals, total shops, active vehicles), quick action alerts. |
| `/provider/shops` | Multi-Shop Management | List of owned shops with verification & active badges; "Add Shop" button. |
| `/provider/shops/[shopId]` | Shop Detail & Delivery Config | Edit address, Leaflet pin picker for exact coordinates, operating hours editor, `delivery_enabled` toggle, `delivery_radius_km`, `delivery_fee`. |
| `/provider/vehicles` | Physical Vehicle Inventory | Filter by shop; table/cards showing `unit_identifier`, title, rates, active toggle, moderation status. |
| `/provider/vehicles/[vehicleId]` | Vehicle Editor & Blocks | Edit specs & pricing, drag-and-drop image uploader (`vehicle-images`), maintenance/offline block calendar (`vehicle_blocks`). |
| `/provider/bookings` | Booking Fulfillment Queue | Filter by shop and status (`Pending`, `Confirmed`, `Active`, `Completed`); action buttons (`Confirm`, `Reject`, `Mark Handed Over`, `Mark Returned`, `No Show`). |
| `/provider/payments` | Payment & Earnings Records | Read-only ledger of booking payments and refunds for owned shops. |

### 2.4 Administrator Dashboard

**Navigation:** Dedicated left sidebar with queue counts (e.g., pending providers, pending shops, open complaints).

| Route | Purpose | Key Sections |
| :--- | :--- | :--- |
| `/admin` | Operations Overview | Platform metrics (pending verifications, active bookings, open complaints, payment exceptions). |
| `/admin/providers` | Provider Verification & Management | Filter by `pending`/`approved`/`rejected`/`suspended`; inspect signed private documents; Approve / Reject (with reason) / Suspend actions. |
| `/admin/shops` | Shop Verification | Review shop address & map coordinates; Approve / Reject / Suspend shop. |
| `/admin/users` | Customer & Account Management | Search accounts, view role, suspend/reactivate accounts. |
| `/admin/vehicles` | Listing Moderation | Inspect flagged/active vehicles; toggle `is_moderated_disabled`. |
| `/admin/bookings` | Booking Oversight | Search all bookings, view full status history, trigger administrative cancellation. |
| `/admin/payments` | Payment & Reconciliation | View payment records, trigger Razorpay reconciliation, record manual adjustments/refunds. |
| `/admin/complaints` | Complaint Resolution | Triage queue (`Open`, `Under Review`, `Resolved`), view linked booking, enter `resolution_notes` and update status. |

---

## 3. Core Reusable Components

- **`LocationSearchBar`:** Combines "Use My Current Location" (browser geolocation) with a manual location input + radius dropdown (`5 km`, `10 km` default, `25 km`, `50 km`, `100 km`).
- **`ShopMap` (Leaflet):** Interactive map with shop pins, active radius circle overlay, and click-to-preview shop cards. In provider shop setup, doubles as a draggable coordinate picker.
- **`DateTimeRangePicker`:** Enforces `end_time > start_time`, prevents past dates, and displays shop operating hours hints.
- **`VehicleCard`:** Displays primary photo, title, category, transmission/fuel/seats, shop name + distance (`e.g., 2.4 km away`), delivery badge, and rate.
- **`StatusBadge`:** Consistent color-coded pill for booking, verification, payment, and complaint statuses.
- **`BookingTimeline`:** Vertical/horizontal step tracker showing `booking_status_history` timestamps.
- **`ResponsiveDataTable`:** Renders full table on `md+` screens and stacked summary cards on mobile.

---

## 4. Form Validation, Loading & Empty States

### 4.1 Forms & Validation States
- **Client + Server Validation:** All forms validate required fields, formats, and numeric bounds inline on blur/submit, and display server-returned field errors.
- **Conflict Handling:** If `POST /api/bookings` returns `409 Conflict`, display a prominent inline alert explaining the vehicle was just reserved and offer a button to refresh availability or return to search.
- **Submit Protection:** Primary action buttons disable and show a spinner while requests are in flight to prevent accidental double-submissions.

### 4.2 Loading States
- **Search & Lists:** Skeleton cards and map placeholder during initial geolocation/fetch.
- **Availability Check:** Inline loading indicator on the pricing/availability panel whenever dates change.
- **Image Uploads:** Per-file progress indicator and preview thumbnail.

### 4.3 Empty States
- **No Shops in Radius:** Clear message ("No approved rental shops found within 10 km") with one-click buttons to expand radius (`25 km`, `50 km`) or change location.
- **No Vehicles Available for Dates:** Suggest adjusting dates/times or viewing other nearby shops.
- **Geolocation Denied:** Non-blocking banner prompting manual location entry or map pin selection.
- **Provider Pending Verification:** Informational banner explaining shops/vehicles remain hidden from public search until admin approval.
- **Empty Queues (Bookings / Complaints):** Helpful illustration/message with relevant next-step CTA.
