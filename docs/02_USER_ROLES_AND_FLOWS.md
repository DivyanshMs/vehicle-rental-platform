# User Roles, Scenarios & Booking Lifecycle

## 1. User Roles & Responsibilities

| Capability Area | Customer | Provider | Administrator |
| :--- | :--- | :--- | :--- |
| **Account & Profile** | Register, login, manage personal profile | Register independently, submit & update provider application | Manage all customer and provider accounts (activate, suspend) |
| **Discovery & Browsing** | Search shops by geolocation/manual location & radius; view approved shops & active vehicles | View own shops & vehicles (preview) | View all shops & vehicles regardless of approval status |
| **Shop Management** | None | Create, update, enable/disable own shops; configure delivery | Verify, approve, reject, or suspend any shop |
| **Vehicle Inventory** | None | Add/edit/deactivate own physical vehicles, images, pricing, availability blocks | Moderate, deactivate, or inspect any vehicle listing |
| **Bookings** | Create, view, track, and cancel own bookings | View and manage bookings for own shops (confirm, reject, handover, return) | View all bookings; intervene/cancel/override in disputes |
| **Payments** | View own booking payment & refund records | View payment/earnings records for own bookings | View and manage all payment records, refunds, and adjustments |
| **Complaints** | Submit complaints on own bookings; view status | Respond to complaints involving own shops/bookings | Investigate, update, and resolve all complaints |

---

## 2. Important Customer Scenarios

### Scenario C1: Location-Based Discovery (Geolocation & Manual Fallback)
1. Customer opens the marketplace search page.
2. Platform requests browser geolocation.
   - **If granted:** Platform centers search on customer's coordinates with the default `10 km` radius and displays nearby approved shops.
   - **If denied or unavailable:** Platform immediately prompts for manual location entry (city, address, or map pin) without blocking access.
3. Customer adjusts the search radius (e.g., from `10 km` to `25 km`) and selects desired rental start/end dates and times.
4. Results update to show approved shops within the radius and their active vehicles available for the selected window.

### Scenario C2: Vehicle Inspection & Fulfillment Selection
1. Customer selects a vehicle from a nearby shop.
2. Customer reviews vehicle specifications, photographs, pricing breakdown (base rate, duration, estimated total), shop location, and pickup/delivery options.
3. Customer selects fulfillment method:
   - **Shop Pickup:** Customer will collect and return the vehicle at the shop's address.
   - **Customer Delivery:** Available only if the shop supports delivery; customer enters delivery address and sees any applicable delivery fee.

### Scenario C3: Booking Creation & Concurrency Conflict
1. Customer submits a booking request for a specific physical vehicle and time window.
2. System performs an atomic availability check:
   - **If available:** Booking is created, the time window is locked for that physical vehicle, and a payment record is initialized.
   - **If another customer just booked the same vehicle (or provider blocked it):** Booking is rejected with a clear conflict message, and the customer is prompted to choose another time or vehicle.

### Scenario C4: Booking Tracking & Cancellation
1. Customer opens "My Bookings" to track real-time status (`Pending`, `Confirmed`, `Active / In Progress`, `Completed`, `Cancelled`, etc.).
2. If plans change before pickup, customer requests cancellation. System applies cancellation rules, updates booking status, releases the vehicle's time window, and updates payment/refund records.

### Scenario C5: Filing a Complaint
1. If a customer experiences an issue (e.g., vehicle condition mismatch, delivery delay, billing issue), they submit a complaint linked to the booking.
2. Administrator reviews and resolves the complaint.

---

## 3. Provider Scenarios

### Scenario P1: Independent Registration & Onboarding Application
1. A rental business owner registers a provider account independently.
2. Provider completes and submits a provider application (business name, contact details, business/tax registration info, operating details).
3. Application enters `Pending Verification` status. Until approved by an administrator, the provider cannot publish shops/vehicles to public search.
4. If rejected, provider views the rejection reason, corrects the application, and re-submits.

### Scenario P2: Multi-Shop & Physical Inventory Setup
1. Once approved, provider creates one or more rental shops (e.g., "Downtown Branch", "Airport Branch"), each with its own address, coordinates, operating hours, and delivery settings.
2. Each new shop undergoes admin verification (or inherits/requires verification per business rule) before appearing publicly.
3. Within each shop, provider adds **individual physical vehicles** (each with its own unit identifier/plate, make/model, specs, photos, hourly/daily pricing, and active/inactive toggle).
4. Provider blocks specific dates/times on a vehicle for maintenance or offline use.

### Scenario P3: Delivery Configuration
1. Provider enables or disables customer delivery per shop (and optionally sets delivery radius/fee).
2. Disabling delivery immediately hides the delivery option for new bookings at that shop without affecting already-confirmed delivery bookings.

### Scenario P4: Receiving & Fulfilling Bookings
1. Provider receives a notification for a new booking at one of their shops.
2. Provider reviews booking details (customer, vehicle unit, dates/times, pickup vs. delivery) and confirms or rejects (if manual approval is used) within the allowed response window.
3. At rental start, provider hands over (or delivers) the vehicle and marks the booking `Active` (in-progress).
4. At rental end, provider inspects the returned vehicle and marks the booking `Completed`.

### Scenario P5: Multi-Provider Isolation Check
1. Provider A logs into their dashboard.
2. Provider A sees only Provider A's shops, vehicles, and bookings. Any attempt to access Provider B's shop or vehicle ID directly is denied (`403 Forbidden` / `404 Not Found`).

---

## 4. Administrator Responsibilities

1. **Customer & Provider Account Governance:**
   - Search and inspect customer and provider accounts.
   - Suspend or reactivate accounts in cases of policy violations, fraud, or repeated no-shows/cancellations.
2. **Provider & Shop Verification:**
   - Review pending provider applications and supporting details; approve or reject with documented reasons.
   - Verify newly created rental shops (confirming valid address, coordinates, and business legitimacy) before public listing.
3. **Vehicle Listing Moderation:**
   - Review reported or newly added vehicle listings; deactivate non-compliant listings (e.g., misleading photos, unsafe vehicles).
4. **Booking & Payment Oversight:**
   - Monitor booking statuses across the marketplace.
   - Manage payment records (verify payment status, record manual refunds/adjustments, handle disputed charges).
5. **Complaint & Cancellation Resolution:**
   - Triage incoming complaints from customers or providers.
   - Mediate disputed cancellations, issue administrative cancellations or partial/full refunds, and log resolution notes.

---

## 5. Booking Lifecycle Requirements

Every booking follows a strict, auditable state machine. Transitions must be validated server-side.

### 5.1 Booking States

| State | Description | Vehicle Time Window Held? |
| :--- | :--- | :--- |
| **`PENDING`** | Booking created by customer, awaiting provider confirmation and/or payment completion. | Yes (temporary/active hold to prevent double-booking) |
| **`CONFIRMED`** | Booking accepted (either automatically or by provider) and ready for pickup/delivery. | Yes |
| **`ACTIVE`** (In Progress) | Vehicle has been handed over / delivered to the customer. | Yes |
| **`COMPLETED`** | Vehicle has been returned to the provider and rental is closed. | Released (historical record) |
| **`CANCELLED_BY_CUSTOMER`** | Cancelled by customer prior to handover. | Released immediately |
| **`CANCELLED_BY_PROVIDER`** | Rejected or cancelled by provider prior to handover. | Released immediately |
| **`CANCELLED_BY_ADMIN`** | Cancelled by administrator (dispute, fraud, emergency). | Released immediately |
| **`NO_SHOW`** | Customer failed to pick up / accept delivery within the grace period. | Released after grace period |

### 5.2 Allowed Transitions

- `PENDING` -> `CONFIRMED` (Provider confirms, or system auto-confirms if configured)
- `PENDING` -> `CANCELLED_BY_CUSTOMER` (Customer cancels)
- `PENDING` -> `CANCELLED_BY_PROVIDER` (Provider rejects)
- `PENDING` -> `CANCELLED_BY_ADMIN` (Admin cancels)
- `CONFIRMED` -> `ACTIVE` (Provider marks vehicle handed over / delivered)
- `CONFIRMED` -> `CANCELLED_BY_CUSTOMER` (Customer cancels before handover)
- `CONFIRMED` -> `CANCELLED_BY_PROVIDER` (Provider cancels with reason; triggers alert/penalty review)
- `CONFIRMED` -> `CANCELLED_BY_ADMIN` (Admin cancels)
- `CONFIRMED` -> `NO_SHOW` (Provider/Admin marks no-show after pickup grace period expires)
- `ACTIVE` -> `COMPLETED` (Provider marks vehicle returned)
- `ACTIVE` -> `CANCELLED_BY_ADMIN` (Rare emergency/dispute termination)

### 5.3 Lifecycle Rules
- **Timestamps:** Every transition must record an immutable timestamp and acting user ID.
- **Immediate Slot Release:** Transitioning to any `CANCELLED_*` or `NO_SHOW` state must immediately release the physical vehicle's reserved time window so other customers can book it.
- **Terminal States:** `COMPLETED`, `CANCELLED_*`, and `NO_SHOW` are terminal states; they cannot transition back to `PENDING`, `CONFIRMED`, or `ACTIVE`.
