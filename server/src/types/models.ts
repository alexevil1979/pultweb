export type Channel = 'form' | 'telegram' | 'max' | 'chat';
export type DialogChannel = 'telegram' | 'max' | 'chat';
export type LeadStatus = 'new' | 'in_dialog' | 'qualified' | 'non_target' | 'stocrm';
export type DialogStatus = 'active' | 'waiting_reply' | 'needs_master' | 'qualified' | 'booked' | 'closed';

export interface WorkspaceSettings {
  id: number;
  business_name: string;
  business_city: string;
  ai_enabled: number;
  compliance_152fz: number;
  llm_provider: 'local_sim' | 'yandexgpt' | 'gigachat' | 'openai_compat';
  llm_model: string;
  system_prompt: string;
  qualification_rule: string;
  booking_start_hour: number;
  booking_end_hour: number;
  cars_per_hour: number;
  work_days_json: string;
  rules_json: string;
  daily_budget_rub: number;
  current_release_version: number;
  updated_at: string;
}

export interface Lead {
  id: number;
  created_at: string;
  client_name: string;
  phone: string;
  car_model: string;
  need_summary: string;
  service_category: string;
  photo_count: number;
  channel: Channel;
  source_detail: string;
  utm_source: string;
  status: LeadStatus;
  is_test: number;
  stocrm_synced: number;
  stocrm_deal_id: string | null;
  booking_id: number | null;
  estimated_value_rub: number;
  dialog_id: number | null;
}

export interface Dialog {
  id: number;
  lead_id: number | null;
  channel: DialogChannel;
  client_name: string;
  client_handle: string;
  car_model: string;
  status: DialogStatus;
  ai_paused: number;
  is_target: number;
  has_booking: number;
  unread_count: number;
  last_message_preview: string;
  last_message_at: string;
  created_at: string;
}

export interface Message {
  id: number;
  dialog_id: number;
  sender: 'client' | 'ai' | 'human' | 'system';
  text: string;
  attachments_json: string;
  tokens_used: number;
  cost_rub: number;
  created_at: string;
}

export interface ServicePrice {
  id: number;
  name: string;
  category: string;
  price_label: string;
  min_price_rub: number;
  clarification: string;
  sort_order: number;
  is_active: number;
}

export interface SalesScript {
  id: number;
  title: string;
  trigger_intent: string;
  category: string;
  instruction: string;
  example_reply: string;
  priority: number;
  is_active: number;
  updated_at: string;
}
