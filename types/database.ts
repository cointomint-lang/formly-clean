// Hand-written types mirroring supabase/migrations/*.sql.
// Regenerate/replace with `supabase gen types typescript` once the project
// is linked to a live Supabase instance; keep this file as the fallback.

export type CareType =
  | "assisted_living"
  | "memory_care"
  | "home_care"
  | "independent_living";

export type UrgencyLevel =
  | "immediate"
  | "within_30_days"
  | "within_90_days"
  | "just_researching";

export type PriceTier = "budget" | "standard" | "premium";

export type LeadStatus =
  | "draft"
  | "submitted"
  | "scoring"
  | "locked"
  | "sold"
  | "expired"
  | "invalid";

export type FacilityMemberRole = "owner" | "staff";
export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "incomplete";
export type TransactionType = "pay_per_lead" | "subscription_credit";
export type TransactionStatus = "pending" | "succeeded" | "failed" | "refunded";

export type Lead = {
  id: string;
  status: LeadStatus;
  care_type: CareType | null;
  urgency: UrgencyLevel | null;
  budget_min: number | null;
  budget_max: number | null;
  special_needs: string[];
  care_recipient_name: string | null;
  relationship_to_seeker: string | null;
  location_city: string | null;
  location_state: string | null;
  location_zip: string | null;
  location_lat: number | null;
  location_lng: number | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  consent_given: boolean;
  consent_text: string | null;
  consent_at: string | null;
  intake_transcript: IntakeMessage[];
  score: Record<string, unknown> | null;
  source: string;
  ip_hash: string | null;
  created_at: string;
  updated_at: string;
}

export type IntakeMessage = {
  role: "user" | "assistant";
  content: string;
  at: string;
}

export type Facility = {
  id: string;
  name: string;
  facility_type: CareType;
  price_tier: PriceTier;
  service_states: string[];
  service_zips: string[];
  capacity_available: number;
  pay_per_lead_rate_cents: number;
  contact_name: string | null;
  contact_email: string;
  contact_phone: string | null;
  stripe_customer_id: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type FacilityMember = {
  user_id: string;
  facility_id: string;
  role: FacilityMemberRole;
  created_at: string;
}

export type LeadLock = {
  id: string;
  lead_id: string;
  facility_id: string;
  locked_at: string;
  locked_by: string;
  expires_at: string | null;
  released_at: string | null;
  release_reason: string | null;
  created_at: string;
}

export type Subscription = {
  id: string;
  facility_id: string;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  plan_tier: string;
  status: SubscriptionStatus;
  lead_credits_per_period: number;
  lead_credits_remaining: number;
  current_period_start: string | null;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
}

export type Transaction = {
  id: string;
  lead_id: string;
  facility_id: string;
  type: TransactionType;
  amount_cents: number;
  currency: string;
  stripe_payment_intent_id: string | null;
  stripe_checkout_session_id: string | null;
  status: TransactionStatus;
  created_at: string;
  updated_at: string;
}

export type LeadEvent = {
  id: string;
  lead_id: string;
  event_type: string;
  actor: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

// Minimal Database type for the supabase-js generic client parameter.
// Only the shapes actually queried by this app are filled in; extend as
// more tables/views are used from the client.
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };
type View<Row> = { Row: Row; Relationships: [] };

export interface Database {
  public: {
    Tables: {
      leads: Table<Lead>;
      facilities: Table<Facility>;
      facility_members: Table<FacilityMember>;
      admin_users: Table<{ user_id: string; created_at: string }>;
      lead_locks: Table<LeadLock>;
      subscriptions: Table<Subscription>;
      transactions: Table<Transaction>;
      lead_events: Table<LeadEvent>;
    };
    Views: {
      admin_facility_performance: View<Record<string, unknown>>;
      admin_revenue_daily: View<Record<string, unknown>>;
      admin_lead_funnel: View<Record<string, unknown>>;
      admin_system_health: View<Record<string, unknown>>;
    };
    Functions: {
      lock_lead_for_facility: {
        Args: { p_lead_id: string; p_facility_id: string; p_locked_by?: string };
        Returns: LeadLock;
      };
      release_lead_lock: {
        Args: { p_lead_id: string; p_reason?: string };
        Returns: void;
      };
      mark_lead_sold: {
        Args: { p_lead_id: string; p_facility_id: string };
        Returns: void;
      };
    };
  };
}
