import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string | null = null;

export function getDbPath(): string {
  if (process.env.DB_PATH) {
    return path.resolve(process.env.DB_PATH);
  }
  return path.resolve(process.cwd(), 'data', 'pult.db');
}

export function initDatabase(customPath?: string): DatabaseSync {
  const targetPath = customPath ? path.resolve(customPath) : getDbPath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors during re-init
    }
    dbInstance = null;
  }

  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  createSchema(db);
  dbInstance = db;
  currentDbPath = targetPath;
  return db;
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
    dbInstance = null;
    currentDbPath = null;
  }
}

function createSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      business_name TEXT NOT NULL,
      business_city TEXT NOT NULL,
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      compliance_152fz INTEGER NOT NULL DEFAULT 1,
      llm_provider TEXT NOT NULL DEFAULT 'local_sim',
      llm_model TEXT NOT NULL DEFAULT 'yandexgpt-lite/latest',
      system_prompt TEXT NOT NULL,
      qualification_rule TEXT NOT NULL,
      booking_start_hour INTEGER NOT NULL DEFAULT 10,
      booking_end_hour INTEGER NOT NULL DEFAULT 20,
      cars_per_hour INTEGER NOT NULL DEFAULT 2,
      work_days_json TEXT NOT NULL,
      rules_json TEXT NOT NULL,
      daily_budget_rub REAL NOT NULL DEFAULT 500,
      current_release_version INTEGER NOT NULL DEFAULT 55,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      car_model TEXT NOT NULL,
      need_summary TEXT NOT NULL,
      service_category TEXT NOT NULL,
      photo_count INTEGER NOT NULL DEFAULT 0,
      channel TEXT NOT NULL,
      source_detail TEXT NOT NULL,
      utm_source TEXT NOT NULL,
      status TEXT NOT NULL,
      is_test INTEGER NOT NULL DEFAULT 0,
      stocrm_synced INTEGER NOT NULL DEFAULT 0,
      stocrm_deal_id TEXT,
      booking_id INTEGER,
      estimated_value_rub INTEGER NOT NULL DEFAULT 0,
      dialog_id INTEGER
    );

    CREATE TABLE IF NOT EXISTS dialogs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER,
      channel TEXT NOT NULL,
      client_name TEXT NOT NULL,
      client_handle TEXT NOT NULL,
      car_model TEXT NOT NULL,
      status TEXT NOT NULL,
      ai_paused INTEGER NOT NULL DEFAULT 0,
      is_target INTEGER NOT NULL DEFAULT 0,
      has_booking INTEGER NOT NULL DEFAULT 0,
      unread_count INTEGER NOT NULL DEFAULT 0,
      last_message_preview TEXT NOT NULL,
      last_message_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dialog_id INTEGER NOT NULL,
      sender TEXT NOT NULL,
      text TEXT NOT NULL,
      attachments_json TEXT NOT NULL DEFAULT '[]',
      tokens_used INTEGER NOT NULL DEFAULT 0,
      cost_rub REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (dialog_id) REFERENCES dialogs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER,
      dialog_id INTEGER,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      car_model TEXT NOT NULL,
      service_name TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      stocrm_synced INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
      FOREIGN KEY (dialog_id) REFERENCES dialogs(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS direct_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      campaign_type TEXT NOT NULL,
      status TEXT NOT NULL,
      impressions INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      spend_rub REAL NOT NULL,
      leads_count INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS direct_daily_stats (
      date TEXT PRIMARY KEY,
      impressions INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      spend_rub REAL NOT NULL,
      leads_count INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS direct_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      estimated_savings_rub INTEGER NOT NULL,
      impact_label TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      applied_at TEXT,
      FOREIGN KEY (campaign_id) REFERENCES direct_campaigns(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS metrika_daily (
      date TEXT PRIMARY KEY,
      visits INTEGER NOT NULL,
      visitors INTEGER NOT NULL,
      goals INTEGER NOT NULL,
      direct_visits INTEGER NOT NULL,
      organic_visits INTEGER NOT NULL,
      search_visits INTEGER NOT NULL,
      referral_visits INTEGER NOT NULL,
      social_visits INTEGER NOT NULL,
      internal_visits INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS metrika_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      count_7d INTEGER NOT NULL,
      count_30d INTEGER NOT NULL,
      sparkline_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webmaster_queries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query TEXT NOT NULL,
      position REAL NOT NULL,
      prev_position REAL NOT NULL,
      impressions INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      ctr REAL NOT NULL,
      target_url TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS blog_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      target_keyword TEXT NOT NULL,
      monthly_demand INTEGER NOT NULL,
      scheduled_date TEXT NOT NULL,
      status TEXT NOT NULL,
      humanization_score INTEGER NOT NULL,
      seo_score INTEGER NOT NULL,
      reindexed INTEGER NOT NULL DEFAULT 0,
      excerpt TEXT NOT NULL,
      content_md TEXT NOT NULL,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS seo_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT NOT NULL UNIQUE,
      section TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      word_count INTEGER NOT NULL,
      has_details_block INTEGER NOT NULL DEFAULT 1,
      indexed INTEGER NOT NULL DEFAULT 1,
      last_crawled_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price_label TEXT NOT NULL,
      min_price_rub INTEGER NOT NULL,
      clarification TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sales_scripts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      trigger_intent TEXT NOT NULL,
      category TEXT NOT NULL,
      instruction TEXT NOT NULL,
      example_reply TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consultant_releases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version INTEGER NOT NULL UNIQUE,
      author TEXT NOT NULL,
      summary TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_insights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subsystem TEXT NOT NULL,
      severity TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      expected_impact TEXT NOT NULL,
      action_type TEXT NOT NULL,
      action_payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_usage_daily (
      date TEXT PRIMARY KEY,
      replies_count INTEGER NOT NULL,
      tokens_total INTEGER NOT NULL,
      cost_rub REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_type TEXT NOT NULL,
      body_text TEXT NOT NULL,
      delivery_status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_connections (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      site_url TEXT NOT NULL,
      site_name TEXT NOT NULL,
      business_city TEXT NOT NULL,
      business_niche TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      contact_address TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Europe/Moscow',
      sitemap_url TEXT NOT NULL,
      public_pult_url TEXT NOT NULL,
      webhook_secret TEXT NOT NULL,
      widget_enabled INTEGER NOT NULL DEFAULT 1,
      widget_title TEXT NOT NULL,
      widget_subtitle TEXT NOT NULL,
      widget_accent_color TEXT NOT NULL DEFAULT '#ff5a1f',
      widget_position TEXT NOT NULL DEFAULT 'right',
      widget_welcome_message TEXT NOT NULL,
      allowed_origins TEXT NOT NULL DEFAULT '*',
      yandex_gpt_api_key TEXT NOT NULL DEFAULT '',
      yandex_folder_id TEXT NOT NULL DEFAULT '',
      yandex_gpt_model TEXT NOT NULL DEFAULT 'yandexgpt-lite/latest',
      gigachat_auth_key TEXT NOT NULL DEFAULT '',
      gigachat_scope TEXT NOT NULL DEFAULT 'GIGACHAT_API_PERS',
      openai_api_key TEXT NOT NULL DEFAULT '',
      openai_base_url TEXT NOT NULL DEFAULT 'https://api.openai.com/v1',
      openai_model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
      metrika_counter_id TEXT NOT NULL DEFAULT '',
      metrika_oauth_token TEXT NOT NULL DEFAULT '',
      metrika_goals_json TEXT NOT NULL DEFAULT '[]',
      direct_oauth_token TEXT NOT NULL DEFAULT '',
      direct_client_login TEXT NOT NULL DEFAULT '',
      direct_auto_apply INTEGER NOT NULL DEFAULT 0,
      webmaster_oauth_token TEXT NOT NULL DEFAULT '',
      webmaster_host_id TEXT NOT NULL DEFAULT '',
      webmaster_auto_reindex INTEGER NOT NULL DEFAULT 1,
      cms_type TEXT NOT NULL DEFAULT 'webhook',
      cms_api_url TEXT NOT NULL DEFAULT '',
      cms_api_user TEXT NOT NULL DEFAULT '',
      cms_api_token TEXT NOT NULL DEFAULT '',
      cms_blog_endpoint TEXT NOT NULL DEFAULT '/wp-json/wp/v2/posts',
      cms_seo_meta_endpoint TEXT NOT NULL DEFAULT '/api/pult/seo-meta',
      cms_auto_publish INTEGER NOT NULL DEFAULT 0,
      crm_type TEXT NOT NULL DEFAULT 'stocrm',
      crm_domain TEXT NOT NULL DEFAULT '',
      crm_api_key TEXT NOT NULL DEFAULT '',
      crm_pipeline_id TEXT NOT NULL DEFAULT '',
      crm_status_id TEXT NOT NULL DEFAULT '',
      crm_auto_sync INTEGER NOT NULL DEFAULT 1,
      tg_seller_bot_token TEXT NOT NULL DEFAULT '',
      tg_report_bot_token TEXT NOT NULL DEFAULT '',
      tg_report_chat_id TEXT NOT NULL DEFAULT '',
      tg_report_schedule TEXT NOT NULL DEFAULT '21:00',
      tg_alert_on_new_lead INTEGER NOT NULL DEFAULT 1,
      tg_alert_on_master_call INTEGER NOT NULL DEFAULT 1,
      max_bot_token TEXT NOT NULL DEFAULT '',
      last_checks_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_leads_channel ON leads(channel);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
    CREATE INDEX IF NOT EXISTS idx_dialogs_channel ON dialogs(channel);
    CREATE INDEX IF NOT EXISTS idx_messages_dialog ON messages(dialog_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(scheduled_date);
  `);
}
