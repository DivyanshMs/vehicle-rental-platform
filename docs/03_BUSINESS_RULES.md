# Business Rules & Ambiguities

## 1. Core Marketplace Invariants (Non-Negotiable Rules)

1. **BR-1 Multi-Provider Ownership Isolation:**
   - Every shop belongs to exactly one provider.
   - Every physical vehicle belongs to exactly one shop (and transitively one provider).
   - A provider may only view and manage their own shops, vehicles, and bookings.
2. **BR-2 Physical Unit Inventory:**
   - Each physical vehicle has its own independent inventory record (e.g., unique unit/registration identifier within the shop/platform).
   - Quantity-based pooling (e.g., "5 units of Model X") is not permitted; bookings always bind to a specific physical vehicle record.
3. **BR-3 Zero Double-Booking:**
   - Two bookings for the same physical vehicle cannot have overlapping `[start_time, end_time)` intervals when both are in slot-holding states (`PENDING`, `CONFIRMED`, `ACTIVE`).
   - Provider maintenance/manual blocks also prevent overlapping bookings for that vehicle.
   - Availability checks and booking creation must be executed atomically on the server.
4. **BR-4 Public Visibility Gating:**
   - A vehicle appears in public search/browsing **if and only if**:
     1. Its owning **Provider** is `Approved` (and not suspended).
     2. Its parent **Shop** is `Approved` and `Active`.
     3. The **Vehicle** itself is `Active`.
5. **BR-5 Location Search Defaults:**
   - Initial search radius defaults to `10 km`.
   - Customers can adjust the search radius within platform limits (proposed MVP bounds: `1 km` to `100 km`).
   - Both browser geolocation and manual location selection must be supported.

---

## 2. Availability, Pricing & Delivery Rules

1. **BR-6 Minimum & Maximum Rental Duration:**
   - Booking `end_time` must be strictly greater than `start_time`, and `start_time` must not be in the past.
   - Minimum rental duration and maximum advance booking window must be enforced consistently (see Section 4 for MVP assumptions).
2. **BR-7 Turnaround / Buffer Time:**
   - A configurable buffer window between consecutive bookings on the same physical vehicle (for cleaning, inspection, or late return cushion) should be considered to prevent back-to-back operational collisions.
3. **BR-8 Price Snapshot at Booking:**
   - When a booking is created, the applicable rental rate, delivery fee (if any), and total price must be snapshotted onto the booking record. Subsequent price edits by the provider must not alter existing confirmed or pending bookings.
4. **BR-9 Delivery Eligibility:**
   - Customer delivery can only be selected if the shop has delivery enabled at the time of booking.
   - If the shop defines a maximum delivery distance, the customer's delivery address must fall within that distance from the shop.
5. **BR-10 Shop Operating Hours:**
   - Pickup and return times (and delivery windows) must fall within the shop's configured operating hours unless the shop explicitly supports 24/7 or after-hours service.

---

## 3. Booking, Cancellation, Payment & Complaint Rules

1. **BR-11 Booking Confirmation Mode:**
   - Bookings enter `PENDING` upon creation and require provider confirmation (or auto-confirmation if enabled—see Section 4).
   - Unconfirmed `PENDING` bookings should expire automatically after a timeout so inventory is not held indefinitely.
2. **BR-12 Cancellation & Refund Eligibility:**
   - Customers may cancel `PENDING` or `CONFIRMED` bookings prior to `ACTIVE` handover.
   - Refund percentage depends on how far in advance the cancellation occurs (see Section 4 for unresolved policy tiers).
   - If a provider cancels a `CONFIRMED` booking, the customer must receive a full refund, and the cancellation is logged for admin monitoring.
3. **BR-13 Payment Record Integrity:**
   - Every booking has an associated payment record tracking amount due, amount paid, payment status (`Unpaid`, `Authorized`, `Paid`, `Refunded`, `Partially Refunded`, `Failed`), and any admin adjustments.
   - Financial records are append-only/auditable; historical payment entries are never silently deleted.
4. **BR-14 Complaint Escalation:**
   - Complaints must be linked to a booking (or specific shop/provider) and have a status (`Open`, `Under Review`, `Resolved`, `Closed`) managed by Administrators.

---

## 4. Ambiguous Business Rules & Explicit Assumptions

The initial product brief leaves several key business rules undefined. Below are the identified ambiguities, the **reasonable MVP assumptions** proposed for design continuity, and the **unresolved decisions** requiring stakeholder confirmation before implementation.

| ID | Ambiguity in Brief | Reasonable MVP Assumption | Unresolved Decision for Stakeholders |
| :--- | :--- | :--- | :--- |
| **AMB-1** | **Booking Confirmation Model:** Does a booking confirm immediately upon creation, or must the provider manually approve each booking? | Provider manual confirmation (`PENDING` -> `CONFIRMED`) with a `24-hour` (or pre-pickup) expiration timeout. | Should MVP use manual provider confirmation, instant auto-confirmation, or a provider-configurable toggle? |
| **AMB-2** | **Payment Timing & Checkout Flow:** Do customers pay online at booking, pay a deposit, or pay at shop pickup? | Bookings record payment status (`Unpaid` / `Paid` / `Refunded`) and support online payment or pay-on-pickup tracking without hardcoding a specific gateway yet. | Is online payment mandatory at booking time, or is pay-at-pickup allowed in MVP? |
| **AMB-3** | **Cancellation & Refund Policy:** What are the exact cutoff windows and penalty/refund percentages? | Free cancellation up to `24 hours` before start time; late cancellation rules configurable by platform policy. | What exact cancellation windows and refund percentages apply, and are they platform-wide or provider-configurable? |
| **AMB-4** | **Pricing Unit & Granularity:** Are vehicles priced per hour, per day (24h), or calendar day? | Support configurable hourly and daily base rates per vehicle; calculate total based on selected duration (hourly for <24h, daily for >=24h, or prorated). | Should pricing be strictly daily, hourly, or hybrid, and how are partial extra hours charged? |
| **AMB-5** | **Delivery Fee & Radius:** Is delivery free, flat-fee, or distance-based? Can delivery radius differ from the `10 km` search radius? | Shop configures delivery `enabled/disabled`, optional flat delivery fee, and optional max delivery radius (defaulting to `10 km`). | Is delivery priced as a flat fee per shop, per-km, or free? Can a vehicle opt out of shop-level delivery? |
| **AMB-6** | **Shop Verification vs. Provider Verification:** When an already-approved provider adds a new shop, does the new shop require separate admin verification? | Yes—every new shop starts in `Pending Verification` and requires admin approval before public listing, as stated in "Verify providers and shops." | Confirm whether every additional shop created by an approved provider requires separate admin approval. |
| **AMB-7** | **Turnaround Buffer Between Bookings:** How much gap is required between one customer's return and the next customer's pickup? | Default `60 minutes` (or `0` configurable per shop) buffer between consecutive bookings on the same physical vehicle. | What default turnaround buffer (if any) should be enforced between bookings? |
| **AMB-8** | **Security Deposits & Damage Claims:** Are security deposits collected, and how are vehicle damages handled? | Out of scope for automated online collection in MVP; handled via provider physical inspection and admin complaint/payment adjustment records. | Are security deposits required in MVP, and if so, are they handled offline at handover or online? |
| **AMB-9** | **Driver's License & Age Verification:** Are license details uploaded online or checked in person? | Checked in person by the provider at handover; customer confirms eligibility at booking. | Must customers upload driver's license documents during registration/booking in MVP? |
| **AMB-10** | **Platform Commission / Marketplace Fee:** Does the platform take a percentage fee from each booking? | Payment records track gross booking amount; commission/payout settlement is deferred or tracked as a platform-level percentage. | What is the marketplace commission model (percentage, flat fee, or deferred for MVP)? |
