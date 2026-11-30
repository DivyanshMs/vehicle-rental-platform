# Project Overview — Vehicle Rental Marketplace

## 1. Purpose & Vision

This repository defines a **multi-provider local vehicle rental marketplace** that connects customers seeking short-term or scheduled vehicle rentals with local vehicle rental providers operating one or more physical rental shops.

The platform enables:
- **Customers** to discover nearby approved rental shops using their current location or a manually selected location, browse individual available vehicles, choose shop pickup or delivery (where supported), and create and track bookings.
- **Providers** to register independently, apply for marketplace approval, manage multiple rental shops, maintain unit-level physical vehicle inventory, configure pricing, availability, and delivery options, and fulfill customer bookings.
- **Administrators** to govern marketplace trust and operations by verifying providers and shops, moderating listings, overseeing bookings and payment records, and resolving complaints and cancellations.

---

## 2. Core Marketplace Principles

1. **Multi-Provider Isolation:** Each provider operates independently. A provider can manage multiple shops and their associated vehicles, but must never view, edit, or manage another provider's shops, vehicles, or bookings.
2. **Physical Unit Inventory:** Every physical vehicle has its own distinct inventory record (e.g., identified by registration/VIN or internal unit ID), rather than generic quantity-based stock. Availability is tracked per physical vehicle.
3. **Strict Double-Booking Prevention:** A customer must never be able to reserve a vehicle for a time window that overlaps with an existing active reservation or provider block on that same physical vehicle.
4. **Approval-Gated Public Visibility:** Only verified/approved providers, approved shops, and active vehicles are visible in public search and browsing results.
5. **Location-First Discovery:** Discovery is centered on geographic proximity, supporting both browser geolocation and manual location selection, with a configurable search radius defaulting to **10 km**.

---

## 3. Conceptual Domain Model

At a product level (independent of database implementation), the marketplace consists of the following core entities:

- **Account / User:** Represents an authenticated person on the platform with one or more assigned roles (`Customer`, `Provider`, `Administrator`).
- **Provider Profile & Application:** Business identity submitted by a provider for administrative verification before their shops and vehicles can go live.
- **Rental Shop:** A physical rental location owned by a provider, with an address, geographic coordinates, operating status, and delivery configuration.
- **Vehicle (Physical Unit):** An individual physical vehicle assigned to a specific shop, with specifications, photographs, pricing rules, availability status, and maintenance/block windows.
- **Booking:** A time-bounded reservation of a specific physical vehicle by a customer, including fulfillment method (pickup or delivery), pricing snapshot, and lifecycle status.
- **Payment Record:** A financial record associated with a booking (charges, deposits, refunds, or adjustments) visible to relevant parties and administrators.
- **Complaint / Dispute:** A support or escalation record linked to a booking, customer, provider, or vehicle, managed by administrators.

---

## 4. MVP Scope vs. Future Features

To keep the initial release focused, reliable, and verifiable, capabilities are separated into **MVP (Phase 1)** and **Future Enhancements**.

### 4.1 MVP Features (In Scope for Initial Release)

- **Accounts & Access:**
  - Customer registration, login, and profile management.
  - Independent provider registration and provider application submission.
  - Role-based access control separating Customer, Provider, and Administrator capabilities.
- **Location-Based Discovery:**
  - Browser geolocation prompt with graceful fallback to manual location entry/selection.
  - Configurable search radius (default `10 km`).
  - Listing of approved nearby shops sorted by distance, showing active vehicles.
- **Vehicle Browsing & Availability:**
  - Vehicle detail view with specifications, photos, pricing, shop details, and delivery availability.
  - Date and time range selection with real-time availability validation against existing bookings and blocks.
- **Booking & Fulfillment:**
  - Shop pickup and customer delivery selection (when enabled by the shop).
  - Atomic booking creation preventing overlapping reservations on the same physical vehicle.
  - Booking status tracking for customers and booking management actions for providers.
  - Basic cancellation flow and payment record tracking.
- **Provider Operations:**
  - Multi-shop creation and management under a single provider account.
  - Unit-level vehicle creation, image upload, pricing configuration, availability toggling, and delivery enable/disable.
- **Admin Governance:**
  - Provider application review (approve/reject).
  - Shop verification/approval and suspension.
  - Customer, provider, vehicle listing, booking, and payment record oversight.
  - Complaint intake and cancellation/dispute resolution.

### 4.2 Future Features (Post-MVP)

- **Dynamic & Seasonal Pricing:** Weekend/holiday surge pricing, long-term discount tiers, promo codes, and coupons.
- **Automated Payouts & Split Settlements:** Automated provider payout schedules, commission deduction automation, and tax invoicing.
- **In-App Real-Time Messaging & Live Tracking:** Chat between customer and provider, live GPS tracking for vehicle delivery.
- **Ratings & Reviews:** Verified post-rental reviews and star ratings for vehicles and shops.
- **Driver's License & Identity Verification (KYC):** Automated customer driver's license OCR/verification before booking confirmation.
- **Fleet Telematics & IoT:** Smart lock integration, automated odometer/fuel logging, and GPS geofencing.
- **Multi-Currency & Localization:** Multi-language UI and regional currency/tax rules.
- **Waitlists & Recurring Rentals:** Notification when a booked vehicle becomes available, or subscription-style rentals.

---

## 5. Document Map

- [01_PRODUCT_REQUIREMENTS.md](file:///d:/AI-Projects/vehicle-rental-platform/docs/01_PRODUCT_REQUIREMENTS.md) — Functional requirements, missing requirements identified, location search specs, and security/privacy requirements.
- [02_USER_ROLES_AND_FLOWS.md](file:///d:/AI-Projects/vehicle-rental-platform/docs/02_USER_ROLES_AND_FLOWS.md) — Role permissions, customer/provider/admin scenarios, and booking lifecycle state machine.
- [03_BUSINESS_RULES.md](file:///d:/AI-Projects/vehicle-rental-platform/docs/03_BUSINESS_RULES.md) — Marketplace invariants, pricing/availability/cancellation rules, and ambiguous rules with explicit assumptions and unresolved decisions.
