/**
 * Wire types of the ProQatar API, written from API_CONTRACT.md and checked against the running backend.
 * The generated schema (`npm run api:types` -> schema.gen.ts) is the machine-checked twin; keep these in step with the contract.
 */
import type { Localized } from "@/lib/i18n/config";
import type { DocumentStatus, InvoiceStatus, PaymentMethod, RequestStatus } from "@/config/constants";
import type { Role } from "@/config/roles";

// ---------- envelopes
export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string[]> };
}
export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// ---------- auth
export interface AuthUser {
  id: string;
  name: string;
  name_ar?: string;
  email: string;
  phone: string;
  roles: Role[];
  language: "en" | "ar";
  email_verified: boolean;
  phone_verified: boolean;
  is_demo?: boolean;
  /** Companies the user is a member of (the first one is the default acting company). */
  memberships?: { company_id: string; name: Localized; role: Role }[];
  company?: { id: string; name: Localized; plan: string; approval_threshold_minor: number } | null;
}
export interface LoginRequest {
  identifier: string;
  password: string;
}
export interface LoginResponse {
  access: string;
  refresh: string;
  /** Seconds until the access token expires (30 minutes in the API). */
  expires_in: number;
  user: AuthUser;
}
export interface OtpChallenge {
  otp_required: true;
  channel: "email" | "sms";
  challenge: string;
}
export interface RegisterIndividualRequest {
  full_name: string;
  email?: string;
  phone?: string;
  password: string;
  language?: "en" | "ar";
}
export interface RegisterCompanyRequest extends RegisterIndividualRequest {
  company_name: string;
  cr_no?: string;
}
export interface InvitationInfo {
  token: string;
  email: string;
  company: Localized;
  role: Role;
  invited_by: string;
  expired: boolean;
}
export interface EmployeeLinkInfo {
  token: string;
  employee: { name: string; job_title: string };
  company: Localized;
  documents: { code: string; name: Localized; status: DocumentStatus; expiry: string | null }[];
  expires_at: string;
}

// ---------- catalogue
export interface Authority {
  code: string;
  en: string;
  ar: string;
}
export interface Category {
  id: string;
  icon: string;
  name: Localized;
  count?: number;
}
export interface DocumentType {
  code: string;
  name: Localized;
  scope?: string;
  accepted_types: string[];
  max_size_mb: number;
  has_expiry: boolean;
}
export interface FlowStage {
  n: number;
  label: Localized;
}
export interface Flow {
  key: string;
  rules?: Record<string, number>;
  stages: FlowStage[];
}

/** Provenance of a government fee. A non-verified fee is never shown as a firm price. */
export type PriceStatus = "verified" | "indicative" | "to_confirm";
export type OurFeeStatus = "unset" | "set" | "demo";
export interface OurFee {
  amount_minor: number | null;
  status: OurFeeStatus;
  quote_required: boolean;
}
export interface GovFee {
  /** null when status is to_confirm: the API never returns a number then. */
  estimate_minor: number | null;
  status: PriceStatus;
  policy: "at_cost";
  to_be_confirmed: boolean;
}
export interface Service {
  /** The id is the route key (/services/[id]); there is no separate slug. */
  id: string;
  category: string;
  authority: Authority;
  /** Offered to companies / to individuals. */
  co: boolean;
  pe: boolean;
  popular: boolean;
  active: boolean;
  flow: string;
  name: Localized;
  official_name?: Localized;
  lifecycle_status?: string;
  our_fee: OurFee;
  gov_fee: GovFee;
  /** min/max are null when status is to_confirm. */
  days: { min: number | null; max: number | null; status: "research" | "to_confirm" };
  version: number;
}
export interface Bundle {
  id: string;
  icon: string;
  name: Localized;
  discount_pct: number;
  days: { min: number | null; max: number | null };
  active: boolean;
  items: string[];
  estimate?: { fee_minor: number; gov_fee_minor: number; discount_minor: number; total_minor: number; gov_fee_to_confirm: boolean; fee_to_confirm: boolean; indicative: boolean };
}
export interface LifecycleStage {
  id: string;
  name: Localized;
  services: string[];
}
export interface Lifecycles {
  company: LifecycleStage[];
  employee: LifecycleStage[];
}
export interface CataloguePayload {
  authorities: Authority[];
  categories: Category[];
  document_types: DocumentType[];
  flows: Flow[];
  services: Service[];
  bundles: Bundle[];
  lifecycles: Lifecycles;
}

// ---------- family
export interface FamilyMember {
  id: number;
  name: Localized;
  relation: "spouse" | "child" | "parent" | "other";
  nationality?: string | null;
  documents?: { id: number; document_type: string; expiry_date: string | null; days_left: number | null }[];
}

// ---------- documents (requested-documents slots) and requests
export interface SlotFile {
  id: number;
  version: number;
  is_current: boolean;
  name: string;
  content_type: string;
  size: number;
  uploaded_at: string;
  uploaded_by?: string | null;
  scan_status?: string;
  review_status?: string;
}
export interface DocumentSlot {
  id: number;
  request: string | null;
  update_id: number | null;
  document_type: string;
  name: Localized;
  required: boolean;
  source: "service" | "staff" | "update";
  status: DocumentStatus;
  due_date: string | null;
  overdue: boolean;
  note: string;
  instructions: Localized;
  subject: { employee_id: number | null; family_member_id: number | null; name: string | null };
  accepted_types: string[];
  max_size_mb: number;
  has_expiry: boolean;
  template_url: string | null;
  current_file: SlotFile | null;
  /** Set when a reviewer rejected the file: the slot is open again. */
  rejection: { reason: string; text: Localized | string } | null;
  waived_reason: string | null;
  /** Vault document this slot feeds (set once a file is accepted). */
  document_id?: number | null;
  uploaded_at?: string | null;
  reviewed_at?: string | null;
}
export interface InvoiceLine {
  id: number;
  kind: "service_fee" | "gov_fee" | "discount" | "delivery";
  description: Localized;
  quantity: number;
  unit_minor: number;
  amount_minor: number;
  authority: string | null;
  gov_paid_minor: number | null;
  receipt_url: string | null;
  at_cost: boolean;
}
export interface InvoiceSummary {
  number: string;
  status: InvoiceStatus;
  total_minor: number;
  issued_on: string;
}
export interface Payment {
  id: number;
  invoice: string;
  method: PaymentMethod | "fawran";
  provider: string;
  status: "pending" | "succeeded" | "paid" | "failed" | "refunded" | string;
  amount_minor: number;
  surcharge_minor: number;
  redirect_url: string | null;
  reference_note: string | null;
  failure_reason: string | null;
}
export interface Invoice extends InvoiceSummary {
  currency: "QAR";
  due_date: string;
  paid_at: string | null;
  request: string | null;
  fee_minor: number;
  gov_fee_minor: number;
  discount_minor: number;
  lines: InvoiceLine[];
  payments: Payment[];
}
export interface RequestFees {
  fee_minor: number;
  gov_fee_minor: number;
  discount_minor: number;
  total_minor: number;
  currency: "QAR";
  gov_fee_at_cost: boolean;
}
export interface ServiceRequest {
  ref: string;
  /** Null for a bundle request (then `bundle` and `items` are set): one request, sub-items with their own stages. */
  service: { id: string; name: Localized; authority: string; category: string } | null;
  bundle: { id: string; name: Localized } | null;
  owner: { type: "company" | "individual"; id: number; name: string };
  stage: 1 | 2 | 3 | 4 | 5 | 6;
  stages: FlowStage[];
  status: RequestStatus;
  priority: string;
  progress: number;
  officer: { id: number; name: string; name_ar?: string } | null;
  opened_at: string;
  eta_date: string | null;
  sla_due_date: string | null;
  sla_breached: boolean;
  closed_at: string | null;
  note: string;
  fees: RequestFees;
  approval: { status: "pending" | "approved" | "rejected" | "none"; threshold_minor?: number };
  version: number;
  items: { id: number; service: string; name: Localized; stage: number; status: RequestStatus; fee_minor: number; gov_fee_minor: number }[];
  subjects: { employee_id: number | null; family_member_id: number | null; name: string }[];
  open_documents: number;
  quantity?: number;
  on_hold_reason?: string;
  /** 1-5 once the client rated the finished request. */
  rating?: number | null;
  /** Detail only. */
  documents?: DocumentSlot[];
  invoices?: InvoiceSummary[];
  history?: { kind: string; to_stage: number | null; to_status: string; note: string; at: string; by: string | null }[];
}
export interface CreateRequestInput {
  /** A service id; for a pack send bundle instead. */
  service?: string;
  bundle?: string;
  family_ids?: number[];
  note?: string;
  delivery?: { method: "courier" | "pickup"; address?: string };
}
export interface PayInvoiceInput {
  method: PaymentMethod | "fawran";
  idempotency_key: string;
  /** Bank transfer: reference typed by the client (plus the proof file). */
  reference?: string;
  proof?: File;
}
export interface PaymentResult {
  payment: Payment;
  invoice: Invoice;
}
/** Only enabled methods are offered at checkout; the owner configures providers in the staff Integrations area. */
export interface PaymentMethodsInfo {
  methods: (PaymentMethod | "fawran")[];
  card_providers: string[];
  default_card_provider: string;
  currency: "QAR";
  min_minor: number;
  max_minor: number | null;
  surcharge: { pct: string; fixed_minor: number };
  card_configured: boolean;
}
export interface Wallet {
  balance_minor: number;
  currency: "QAR";
  low_balance_minor: number;
  low: boolean;
}

// ---------- notifications
export interface NotificationItem {
  id: number;
  kind: string;
  tone: "ok" | "warn" | "bad" | "info";
  title: Localized;
  body: Localized;
  link: string | null;
  read: boolean;
  created_at: string;
}

// ---------- public
export interface TrackResult {
  reference: string;
  service: Localized;
  stage: number;
  stages: FlowStage[];
  status: RequestStatus;
  eta_date: string | null;
  opened_at: string;
  needs_action: boolean;
}

// ---------- system
export interface SystemStatus {
  demo_mode: boolean;
  demo_allowed?: boolean;
  business_configured?: boolean;
  business_missing_count?: number;
}
/** Business facts come from the backend; every field may be missing (the UI shows a "not configured" state). */
export interface BusinessProfile {
  configured: boolean;
  name: Localized | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: Localized | null;
  opening_hours: { days: Localized; from: string; to: string }[] | null;
  /** Only for signed-in users. */
  bank_details: { bank: string; account_name: string; iban: string; reference_rules: Localized | null } | null;
}
export interface SetupChecklist {
  items: { key: string; done: boolean; label: Localized }[];
  ready: boolean;
}

/** Title of a request: the service, or the bundle for bundle requests. */
export function requestTitle(r: Pick<ServiceRequest, "service" | "bundle">): Localized {
  return r.service?.name ?? r.bundle?.name ?? { en: "", ar: "" };
}
