export type UserRole = "customer" | "provider" | "admin";

export type VerificationStatus = "pending" | "approved" | "rejected" | "suspended";

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "out_for_delivery"
  | "active"
  | "completed"
  | "cancelled_by_customer"
  | "cancelled_by_provider"
  | "cancelled_by_admin"
  | "no_show"
  | "expired";

export type PaymentStatus =
  | "unpaid"
  | "initiated"
  | "authorized"
  | "paid"
  | "failed"
  | "partially_refunded"
  | "refunded";

export type ComplaintStatus = "open" | "under_review" | "resolved" | "closed";

export type FulfillmentType = "pickup" | "delivery";

export interface NavItem {
  label: string;
  href: string;
  description?: string;
}
