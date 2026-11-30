# Product Requirements — Vehicle Rental Marketplace

## 1. Functional Requirements (Core Brief)

### 1.1 Customer Requirements
- **FR-C1 Location Search:** Customers must be able to search for rental shops using browser geolocation or manual location selection.
- **FR-C2 Configurable Radius:** Search results must default to a `10 km` radius and allow the customer to adjust the radius within platform-supported bounds.
- **FR-C3 Shop & Vehicle Browsing:** Customers must be able to browse approved nearby shops and view active vehicles available at those shops.
- **FR-C4 Vehicle Details:** Customers must be able to view each vehicle's specifications, photographs, pricing, and availability.
- **FR-C5 Date & Time Selection:** Customers must be able to select pickup/start and return/end dates and times, and see real-time availability for that window.
- **FR-C6 Fulfillment Method:** Customers must be able to choose **shop pickup** or **customer delivery** (only when delivery is supported/enabled by the shop/vehicle).
- **FR-C7 Booking Creation & Management:** Customers must be able to create bookings, view upcoming/past bookings, and manage active bookings (e.g., request cancellation within policy).
- **FR-C8 Booking Status Tracking:** Customers must be able to track the current lifecycle status of each booking.

### 1.2 Provider Requirements
- **FR-P1 Independent Registration & Application:** Providers must be able to register independently and submit a provider application with business/verification details.
- **FR-P2 Multi-Shop Management:** Approved providers must be able to create and manage multiple rental shops under their account.
- **FR-P3 Unit-Level Vehicle Inventory:** Providers must be able to add individual physical vehicles to a specific shop, upload vehicle images, and edit vehicle specifications.
- **FR-P4 Pricing & Availability Configuration:** Providers must be able to configure pricing (e.g., hourly/daily rates) and manage vehicle availability (active/inactive status and maintenance/blocked dates).
- **FR-P5 Delivery Configuration:** Providers must be able to enable or disable customer delivery (at the shop level, and optionally override or reflect at vehicle level).
- **FR-P6 Booking Fulfillment:** Providers must be able to receive incoming bookings for their shops and manage them through their lifecycle (confirm, reject, mark picked up/delivered, mark returned/completed, or cancel).

### 1.3 Administrator Requirements
- **FR-A1 User & Provider Management:** Administrators must be able to view, activate, suspend, or manage customer and provider accounts.
- **FR-A2 Provider & Shop Verification:** Administrators must be able to review provider applications and verify/approve (or reject/suspend) providers and individual rental shops.
- **FR-A3 Vehicle Listing Moderation:** Administrators must be able to inspect, deactivate, or moderate vehicle listings that violate marketplace policies.
- **FR-A4 Booking & Payment Oversight:** Administrators must be able to view and manage bookings and associated payment records (e.g., recording refunds, adjustments, or dispute holds).
- **FR-A5 Complaints & Cancellations:** Administrators must be able to receive, investigate, and resolve customer/provider complaints and escalated cancellations.

---

## 2. Location-Based Search Requirements

Location-based discovery is a primary entry point for customers and must satisfy the following requirements:

1. **Dual Location Input:**
   - **Browser Geolocation:** Prompt the user for location permission. If granted, capture latitude/longitude and display nearby shops.
   - **Manual Location Selection:** Allow the user to enter/select a city, neighborhood, address, or landmark (via geocoding/place selection or coordinate-backed location picker) when geolocation is unavailable, denied, or when searching for a different area (e.g., planning a trip).
2. **Search Radius Behavior:**
   - Default radius: **10 km**.
   - Configurable radius: Customer can adjust the radius (reasonable MVP options: e.g., `5 km`, `10 km`, `25 km`, `50 km`, or a slider within `[1 km, 100 km]`).
3. **Distance Calculation & Ranking:**
   - Distance is calculated between the customer's search point and each approved shop's registered coordinates.
   - Results should display the approximate distance from the search point and default to sorting by nearest first.
4. **Public Visibility Filtering:**
   - Only shops belonging to **approved providers** that are themselves **approved/active** and have at least one **active** vehicle (or optionally show all approved shops with an indicator if no vehicles match the selected dates) appear in public search results.
5. **Delivery Radius vs. Search Radius:**
   - A shop appearing within the customer's search radius does not automatically guarantee delivery is available to the customer's exact address; delivery eligibility must be validated against the shop's delivery setting and (if configured) maximum delivery distance.
6. **Graceful Degradation:**
   - If browser geolocation is denied, timed out, or unsupported, the UI must not block the user; it must immediately present the manual location selector with a clear prompt.

---

## 3. Missing Functional Requirements Identified

The initial product brief omits several functional capabilities required for a complete, operable marketplace. These should be confirmed with stakeholders; reasonable MVP defaults are noted:

1. **Authentication & Account Recovery:**
   - Login, logout, password reset/recovery, and email/phone verification are not mentioned. *MVP assumption: standard email/password authentication with verification and password reset.*
2. **Search Filtering & Sorting:**
   - Beyond location and dates, customers typically need to filter by vehicle type/category (e.g., car, scooter, bike, SUV), transmission, fuel type, seating capacity, delivery availability, and price range, and sort by distance or price.
3. **Shop Operating Hours & Holidays:**
   - Pickup and delivery times depend on when a shop is open. Without operating hours, customers could book pickups at 3:00 AM when the shop is closed. *MVP assumption: each shop defines operating hours/days, and booking times are validated against them.*
4. **Provider Maintenance / Manual Availability Blocks:**
   - Providers need a way to block a specific vehicle for maintenance, offline rentals, or inspections without deleting or permanently deactivating the listing.
5. **Payment Checkout & Refund Workflow:**
   - The brief mentions "payment records" under Admin functionality, but does not specify how customers pay (online payment at booking, pay at pickup, security deposit) or how refunds are triggered on cancellation. *Assumption: payment status and records are tracked per booking; exact payment processor/checkout model is an unresolved decision.*
6. **Notifications & Alerts:**
   - Customers and providers need timely notifications (in-app and/or email) for booking creation, confirmation, rejection, cancellation, upcoming pickup/return reminders, and complaint updates.
7. **Customer Complaint Submission Flow:**
   - Admin functionality includes "Handle complaints," which implies customers (and providers) must have a UI/flow to submit a complaint linked to a booking.
8. **Driver Eligibility / License Verification:**
   - Vehicle rentals legally require a valid driver's license (and often minimum age) for motorized vehicles. The brief does not specify whether license details are collected online or verified physically at handover. *MVP assumption: physical verification at handover by provider, with an optional customer acknowledgment checkbox during booking.*
9. **Provider Application Re-submission & Rejection Feedback:**
   - If an admin rejects a provider application or shop, the provider needs to see the rejection reason and be able to update and re-submit.

---

## 4. Security, Privacy & Data Isolation Requirements

1. **Role-Based Access Control (RBAC):**
   - Every API endpoint and UI route must enforce strict role checks (`Customer`, `Provider`, `Administrator`).
   - Privilege escalation (e.g., a customer accessing provider or admin routes) must be blocked server-side.
2. **Multi-Tenant / Provider Data Isolation:**
   - Every provider-owned resource (shop, vehicle, vehicle image, booking, payout/payment view) must be scoped to the authenticated provider's ownership.
   - A provider must **never** be able to read, modify, or delete another provider's shops, vehicles, or bookings, even if guessing resource IDs (prevent IDOR).
3. **Public vs. Private Data Exposure:**
   - Public endpoints must only return **approved** providers/shops and **active** vehicles.
   - Sensitive provider business documents (tax IDs, registration certificates submitted in applications) and customer PII (full address, phone, email, payment details) must never be exposed in public search responses.
4. **Location Privacy:**
   - Browser geolocation coordinates are used only for search/distance calculation (and delivery address if the customer explicitly submits a booking). They must not be shared with providers prior to a confirmed delivery booking or stored/exposed publicly.
5. **Concurrency & Integrity:**
   - Booking creation must enforce server-side transactional/atomic locking per physical vehicle to guarantee that concurrent requests cannot double-book the same vehicle.
6. **Auditability:**
   - Administrative actions (provider/shop approval or rejection, account suspension, booking overrides, payment adjustments, complaint resolutions) must record who performed the action, when, and why.
7. **Media & Input Validation:**
   - Uploaded vehicle images and application documents must be validated for file type, size, and safe storage; all user inputs must be validated and sanitized server-side.
