import type {
  BookingStatus,
  ComplaintStatus,
  FulfillmentType,
  PaymentStatus,
  UserRole,
  VerificationStatus,
} from "./domain";

export interface ProfileRow {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string | null;
  is_suspended: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProviderRow {
  id: string;
  user_id: string;
  business_name: string;
  business_email: string;
  business_phone: string;
  registration_number: string | null;
  tax_id: string | null;
  document_paths: string[];
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
  is_suspended: boolean;
  created_at: string;
  updated_at: string;
}

export interface RentalShopRow {
  id: string;
  provider_id: string;
  name: string;
  description: string | null;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  timezone: string;
  latitude: number;
  longitude: number;
  operating_hours: Record<string, { open: string; close: string; closed?: boolean }>;
  delivery_enabled: boolean;
  delivery_radius_km: number | null;
  delivery_fee: number;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleRow {
  id: string;
  shop_id: string;
  provider_id: string;
  unit_identifier: string;
  title: string;
  category: string;
  make: string;
  model: string;
  year: number;
  transmission: string;
  fuel_type: string;
  seating_capacity: number;
  specs: Record<string, unknown>;
  hourly_rate: number | null;
  daily_rate: number;
  currency: string;
  is_active: boolean;
  is_moderated_disabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleImageRow {
  id: string;
  vehicle_id: string;
  provider_id: string;
  storage_path: string;
  public_url: string;
  display_order: number;
  is_primary: boolean;
  created_at: string;
}

export interface VehicleBlockRow {
  id: string;
  vehicle_id: string;
  provider_id: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  created_by: string;
  created_at: string;
}

export interface BookingRow {
  id: string;
  booking_reference: string;
  customer_id: string;
  vehicle_id: string;
  shop_id: string;
  provider_id: string;
  start_time: string;
  end_time: string;
  fulfillment_type: FulfillmentType;
  delivery_address: string | null;
  base_amount: number;
  delivery_fee: number;
  total_amount: number;
  currency: string;
  status: BookingStatus;
  cancellation_reason: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  confirmed_at: string | null;
  out_for_delivery_at: string | null;
  delivery_partner_name: string | null;
  delivery_partner_phone: string | null;
  delivery_eta_note: string | null;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingHandoverOtpRow {
  booking_id: string;
  otp_code: string;
  failed_attempts: number;
  locked_until: string | null;
  verified_at: string | null;
  verified_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentWebhookEventRow {
  id: string;
  gateway: string;
  event_id: string;
  event_type: string;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  payload: Record<string, unknown>;
  processing_status: string;
  error_message: string | null;
  received_at: string;
}

export interface AuditLogRow {
  id: string;
  actor_id: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PlatformSettingsRow {
  id: string;
  default_search_radius_km: number;
  online_hold_minutes: number;
  free_cancellation_hours: number;
  maintenance_mode: boolean;
  support_email: string;
  updated_by: string | null;
  updated_at: string;
}

export interface PaymentRow {
  id: string;
  booking_id: string;
  customer_id: string;
  provider_id: string;
  amount: number;
  currency: string;
  payment_method: "online" | "pay_at_pickup";
  status: PaymentStatus;
  gateway: string;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  refunded_amount: number;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ComplaintRow {
  id: string;
  booking_id: string;
  filed_by: string;
  against_provider_id: string | null;
  against_customer_id: string | null;
  category: string;
  subject: string;
  description: string;
  status: ComplaintStatus;
  provider_response: string | null;
  responded_at: string | null;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}
