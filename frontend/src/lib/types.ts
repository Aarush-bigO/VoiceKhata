export type VoiceStage = "idle" | "listening" | "processing" | "speaking";

export interface LedgerEntry {
  id: number;
  customer_name: string;
  item_description: string;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  entry_type: "credit" | "payment" | "sale" | "expense" | "invoice" | "refund" | string;
  payment_mode: "cash" | "upi" | "credit" | string;
  hsn_code: string;
  gst_rate: number;
  raw_voice_text: string;
  created_at: string;
  is_settled: boolean;
}

export interface CustomerRecord {
  id: number;
  name: string;
  phone: string;
  total_credit: number;
  total_paid: number;
  total_due: number;
  reminder_count: number;
  days_overdue: number;
  last_transaction: string | null;
  upi_uri?: string;
  whatsapp_url?: string;
  tone?: string;
  bandit?: {
    channel: string;
    tone: string;
    timing: string;
    confidence: number;
    best_historical_rate?: number;
  } | null;
}

export interface PayScoreSummary {
  score: number;
  tier: string;
  eligible_loan_inr: number;
  repayment_pct: number;
  digital_mix_pct: number;
  regularity_pct: number;
}

export interface TopDebtor {
  id: number;
  name: string;
  phone: string;
  due: number;
  days_overdue: number;
  reminder_count: number;
  upi_uri?: string;
  whatsapp_url?: string;
  tone?: string;
  bandit?: {
    channel: string;
    tone: string;
    timing: string;
    confidence: number;
    best_historical_rate?: number;
  } | null;
}

export interface DashboardStats {
  total_sales_today: number;
  total_expense_today: number;
  net_profit_today: number;
  total_credit_today: number;
  total_payments_today: number;
  upi_today: number;
  cash_today: number;
  total_outstanding: number;
  total_customers: number;
  entries_today: number;
  top_debtors: TopDebtor[];
  payscore: PayScoreSummary;
  hinglish_nudge: string;
}

export interface GstTransactionRow {
  id: number;
  customer_name: string;
  item: string;
  type: string;
  amount: number;
  hsn_code: string;
  gst_rate: number;
  tax_amount: number;
}

export interface GstReport {
  output_gst: number;
  input_itc: number;
  net_payable: number;
  estimated_ca_savings: number;
  filing_period: string;
  total_count?: number;
  transactions: GstTransactionRow[];
}

export interface ForecastDay {
  day: string;
  date?: string;
  predicted_income: number;
  predicted_expense: number;
  projected_balance: number;
  festival: string;
}

export interface SchemeCard {
  name: string;
  benefit: string;
  eligibility: string;
}

export interface ForecastData {
  days: ForecastDay[];
  payscore: PayScoreSummary;
  schemes: SchemeCard[];
  gst_days_left?: number;
  crunch_warnings?: string[];
}

export interface AgentRosterItem {
  id?: number;
  slug: string;
  name: string;
  role: string;
  reports_to?: string;
  goal?: string;
  adapter_type?: string;
  budget_cap: string;
  status: "active" | "paused" | "budget_exceeded" | string;
  monthly_budget_units: number;
  units_used: number;
  runs_count?: number;
  avg_latency_ms?: number;
  last_heartbeat_at?: string | null;
}

export interface AgentActionLog {
  id: number;
  agent_name: string;
  action_title: string;
  summary: string;
  status: "completed" | "awaiting_approval" | "running" | "rejected" | string;
  amount_inr: number;
  latency_ms: number;
  requires_approval: boolean;
  target_customer: string;
  created_at: string;
}

export interface AgentsResponse {
  company_goal?: string;
  roster: AgentRosterItem[];
  logs: AgentActionLog[];
}

export interface ParsedVoiceEntities {
  type?: string;
  customer_name?: string | null;
  item_description?: string;
  total_amount?: number;
  paid_amount?: number;
  due_amount?: number;
  payment_mode?: string;
  hsn_code?: string;
  gst_rate?: number;
  engine?: string;
  latency_ms?: number;
  confidence?: number;
  raw_text?: string;
}

export interface GstInvoice {
  invoice_number: string;
  shop_name: string;
  shop_gstin: string;
  shop_upi: string;
  customer_name: string;
  item_description: string;
  hsn_code: string;
  gst_rate: number;
  taxable_value: number;
  cgst: number;
  sgst: number;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  payment_mode: string;
  created_at: string;
  upi_uri: string;
}

export interface MorningBriefing {
  briefing_text: string;
  today_sales: number;
  yesterday_sales: number;
  pending_udhaar: number;
  gst_days_left: number;
  payscore: number;
}

export interface StoreSettings {
  shop_name: string;
  upi_vpa: string;
  gstin: string;
}

export interface EnterpriseSearchHit {
  type: string;
  title: string;
  detail: string;
  id: string;
}

export interface EnterpriseStatsResponse {
  kb_stats: {
    total_records: number;
    indexed_unique_tokens: number;
    cities_covered: number;
    apmc_mandis_covered: number;
    index_search_latency: string;
    domains: Record<string, number>;
  };
  mandi_rates: Array<{
    mandi_id: string;
    commodity: string;
    mandi_name: string;
    modal_price: number;
    unit: string;
    trend: string;
  }>;
  sku_alerts: Array<{
    sku_id: string;
    name: string;
    mrp: number;
    stock: number;
    action: string;
  }>;
  fx: {
    source: string;
    base: string;
    inr: number;
    eur_inr: number;
    sgd_inr: number;
    updated_utc: string;
  };
  providers: {
    active_nlu_mode: string;
    zero_key_resilient: boolean;
    connectors: Record<string, boolean>;
  };
}

export interface AnomalyAlert {
  kind: string;
  severity: string;
  entry_id?: number;
  customer: string;
  amount: number;
  detail: string;
}

export interface BanditRecommendation {
  customer_id: number;
  customer_name: string;
  due: number;
  days_overdue: number;
  channel: string;
  tone: string;
  timing: string;
  confidence: number;
  action_key: string;
  reasoning: string;
  best_historical_rate: number;
}

export interface IfscVerification {
  valid: boolean;
  ifsc: string;
  source?: string;
  bank?: string;
  branch?: string;
  city?: string;
  state?: string;
  upi_enabled?: boolean;
  imps_enabled?: boolean;
  error?: string;
}
