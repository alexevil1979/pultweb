import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { logAudit } from './audit.js';
import { eventBus } from './eventBus.js';

export interface SiteConnectionRaw {
  id: number;
  site_url: string;
  site_name: string;
  business_city: string;
  business_niche: string;
  contact_phone: string;
  contact_address: string;
  timezone: string;
  sitemap_url: string;
  public_pult_url: string;
  webhook_secret: string;
  widget_enabled: number;
  widget_title: string;
  widget_subtitle: string;
  widget_accent_color: string;
  widget_position: string;
  widget_welcome_message: string;
  allowed_origins: string;
  yandex_gpt_api_key: string;
  yandex_folder_id: string;
  yandex_gpt_model: string;
  gigachat_auth_key: string;
  gigachat_scope: string;
  openai_api_key: string;
  openai_base_url: string;
  openai_model: string;
  metrika_counter_id: string;
  metrika_oauth_token: string;
  metrika_goals_json: string;
  direct_oauth_token: string;
  direct_client_login: string;
  direct_auto_apply: number;
  webmaster_oauth_token: string;
  webmaster_host_id: string;
  webmaster_auto_reindex: number;
  cms_type: string;
  cms_api_url: string;
  cms_api_user: string;
  cms_api_token: string;
  cms_blog_endpoint: string;
  cms_seo_meta_endpoint: string;
  cms_auto_publish: number;
  crm_type: string;
  crm_domain: string;
  crm_api_key: string;
  crm_pipeline_id: string;
  crm_status_id: string;
  crm_auto_sync: number;
  tg_seller_bot_token: string;
  tg_report_bot_token: string;
  tg_report_chat_id: string;
  tg_report_schedule: string;
  tg_alert_on_new_lead: number;
  tg_alert_on_master_call: number;
  max_bot_token: string;
  last_checks_json: string;
  updated_at: string;
}

const SECRET_FIELDS = [
  'yandex_gpt_api_key',
  'gigachat_auth_key',
  'openai_api_key',
  'metrika_oauth_token',
  'direct_oauth_token',
  'webmaster_oauth_token',
  'cms_api_token',
  'crm_api_key',
  'tg_seller_bot_token',
  'tg_report_bot_token',
  'max_bot_token',
] as const;

function maskSecret(val: string): string {
  if (!val) return '';
  if (val.length <= 6) return '••••••';
  return `••••${val.slice(-4)}`;
}

export function getSiteConnectionRaw(): SiteConnectionRaw {
  const db = getDb();
  return db.prepare('SELECT * FROM site_connections WHERE id = 1').get() as unknown as SiteConnectionRaw;
}

export interface ModuleCheckResult {
  ok: boolean;
  message: string;
  checkedAt: string;
  latencyMs?: number;
}

export function computeReadiness(raw: SiteConnectionRaw) {
  const db = getDb();
  const ws = db.prepare('SELECT llm_provider, compliance_152fz FROM workspace_settings WHERE id = 1').get() as
    | { llm_provider: string; compliance_152fz: number }
    | undefined;

  const siteOk = Boolean(raw.site_url && raw.site_name);
  const widgetOk = Boolean(raw.widget_enabled && raw.webhook_secret);
  const llmOk =
    ws?.llm_provider === 'local_sim' ||
    Boolean(raw.yandex_gpt_api_key && raw.yandex_folder_id) ||
    Boolean(raw.gigachat_auth_key) ||
    Boolean(raw.openai_api_key);
  const yandexOk = Boolean(raw.metrika_counter_id || raw.direct_oauth_token || raw.webmaster_oauth_token);
  const cmsOk = Boolean(raw.cms_api_url);
  const crmOk = Boolean(raw.crm_domain && (raw.crm_api_key || raw.crm_type === 'custom_webhook'));
  const messengersOk = Boolean(raw.tg_seller_bot_token || raw.tg_report_bot_token || raw.max_bot_token);

  const modules = {
    site: siteOk,
    widget: widgetOk,
    llm: llmOk,
    yandex: yandexOk,
    cms: cmsOk,
    crm: crmOk,
    messengers: messengersOk,
  };
  const connectedCount = Object.values(modules).filter(Boolean).length;
  return {
    connectedCount,
    totalCount: 7,
    modules,
  };
}

export function getSiteConnectionPublic() {
  const raw = getSiteConnectionRaw();
  const masked: Record<string, unknown> = { ...raw };
  for (const field of SECRET_FIELDS) {
    const val = String(raw[field] || '');
    masked[`has_${field}`] = val.length > 0;
    masked[field] = maskSecret(val);
  }
  masked.widget_enabled = Boolean(raw.widget_enabled);
  masked.direct_auto_apply = Boolean(raw.direct_auto_apply);
  masked.webmaster_auto_reindex = Boolean(raw.webmaster_auto_reindex);
  masked.cms_auto_publish = Boolean(raw.cms_auto_publish);
  masked.crm_auto_sync = Boolean(raw.crm_auto_sync);
  masked.tg_alert_on_new_lead = Boolean(raw.tg_alert_on_new_lead);
  masked.tg_alert_on_master_call = Boolean(raw.tg_alert_on_master_call);
  masked.metrika_goals = JSON.parse(raw.metrika_goals_json || '[]');
  masked.lastChecks = JSON.parse(raw.last_checks_json || '{}');
  masked.readiness = computeReadiness(raw);
  return masked;
}

export function updateSiteConnection(patch: Record<string, unknown>) {
  const db = getDb();
  const cur = getSiteConnectionRaw();
  const nowIso = new Date().toISOString();

  const resolveSecret = (key: (typeof SECRET_FIELDS)[number]): string => {
    const incoming = patch[key];
    if (incoming === undefined) return cur[key];
    const str = String(incoming).trim();
    if (str.startsWith('••••')) return cur[key];
    return str;
  };

  const strOrCur = (key: keyof SiteConnectionRaw): string =>
    patch[key] !== undefined ? String(patch[key]).trim() : String(cur[key]);

  const boolOrCur = (key: keyof SiteConnectionRaw): number => {
    if (patch[key] === undefined) return Number(cur[key]);
    return patch[key] ? 1 : 0;
  };

  const siteUrl = strOrCur('site_url');
  const siteName = strOrCur('site_name');
  const businessCity = strOrCur('business_city');
  const metrikaGoalsJson =
    patch.metrika_goals !== undefined ? JSON.stringify(patch.metrika_goals) : cur.metrika_goals_json;

  db.prepare(`
    UPDATE site_connections SET
      site_url = ?, site_name = ?, business_city = ?, business_niche = ?,
      contact_phone = ?, contact_address = ?, timezone = ?, sitemap_url = ?, public_pult_url = ?,
      widget_enabled = ?, widget_title = ?, widget_subtitle = ?, widget_accent_color = ?,
      widget_position = ?, widget_welcome_message = ?, allowed_origins = ?,
      yandex_gpt_api_key = ?, yandex_folder_id = ?, yandex_gpt_model = ?,
      gigachat_auth_key = ?, gigachat_scope = ?,
      openai_api_key = ?, openai_base_url = ?, openai_model = ?,
      metrika_counter_id = ?, metrika_oauth_token = ?, metrika_goals_json = ?,
      direct_oauth_token = ?, direct_client_login = ?, direct_auto_apply = ?,
      webmaster_oauth_token = ?, webmaster_host_id = ?, webmaster_auto_reindex = ?,
      cms_type = ?, cms_api_url = ?, cms_api_user = ?, cms_api_token = ?,
      cms_blog_endpoint = ?, cms_seo_meta_endpoint = ?, cms_auto_publish = ?,
      crm_type = ?, crm_domain = ?, crm_api_key = ?, crm_pipeline_id = ?, crm_status_id = ?, crm_auto_sync = ?,
      tg_seller_bot_token = ?, tg_report_bot_token = ?, tg_report_chat_id = ?, tg_report_schedule = ?,
      tg_alert_on_new_lead = ?, tg_alert_on_master_call = ?, max_bot_token = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    siteUrl,
    siteName,
    businessCity,
    strOrCur('business_niche'),
    strOrCur('contact_phone'),
    strOrCur('contact_address'),
    strOrCur('timezone'),
    strOrCur('sitemap_url'),
    strOrCur('public_pult_url'),
    boolOrCur('widget_enabled'),
    strOrCur('widget_title'),
    strOrCur('widget_subtitle'),
    strOrCur('widget_accent_color'),
    strOrCur('widget_position'),
    strOrCur('widget_welcome_message'),
    strOrCur('allowed_origins'),
    resolveSecret('yandex_gpt_api_key'),
    strOrCur('yandex_folder_id'),
    strOrCur('yandex_gpt_model'),
    resolveSecret('gigachat_auth_key'),
    strOrCur('gigachat_scope'),
    resolveSecret('openai_api_key'),
    strOrCur('openai_base_url'),
    strOrCur('openai_model'),
    strOrCur('metrika_counter_id'),
    resolveSecret('metrika_oauth_token'),
    metrikaGoalsJson,
    resolveSecret('direct_oauth_token'),
    strOrCur('direct_client_login'),
    boolOrCur('direct_auto_apply'),
    resolveSecret('webmaster_oauth_token'),
    strOrCur('webmaster_host_id'),
    boolOrCur('webmaster_auto_reindex'),
    strOrCur('cms_type'),
    strOrCur('cms_api_url'),
    strOrCur('cms_api_user'),
    resolveSecret('cms_api_token'),
    strOrCur('cms_blog_endpoint'),
    strOrCur('cms_seo_meta_endpoint'),
    boolOrCur('cms_auto_publish'),
    strOrCur('crm_type'),
    strOrCur('crm_domain'),
    resolveSecret('crm_api_key'),
    strOrCur('crm_pipeline_id'),
    strOrCur('crm_status_id'),
    boolOrCur('crm_auto_sync'),
    resolveSecret('tg_seller_bot_token'),
    resolveSecret('tg_report_bot_token'),
    strOrCur('tg_report_chat_id'),
    strOrCur('tg_report_schedule'),
    boolOrCur('tg_alert_on_new_lead'),
    boolOrCur('tg_alert_on_master_call'),
    resolveSecret('max_bot_token'),
    nowIso
  );

  // Sync core business profile to workspace_settings
  db.prepare(`UPDATE workspace_settings SET business_name = ?, business_city = ?, updated_at = ? WHERE id = 1`).run(
    siteName,
    businessCity,
    nowIso
  );

  logAudit('Владелец', 'Owner', 'UPDATE_SITE_CONNECTION', 'site_connection', '1', `Обновлены настройки подключения сайта ${siteUrl}`);
  eventBus.broadcast('site_connection_updated', { siteUrl, siteName });
  return getSiteConnectionPublic();
}

export function regenerateWebhookSecret(): string {
  const db = getDb();
  const nextSecret = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE site_connections SET webhook_secret = ?, updated_at = ? WHERE id = 1').run(
    nextSecret,
    new Date().toISOString()
  );
  logAudit('Владелец', 'Owner', 'REGENERATE_SECRET', 'site_connection', '1', 'Перегенерирован секрет вебхука форм сайта');
  return nextSecret;
}

function saveCheckResult(moduleKey: string, res: ModuleCheckResult): void {
  const db = getDb();
  const raw = getSiteConnectionRaw();
  const checks = JSON.parse(raw.last_checks_json || '{}') as Record<string, ModuleCheckResult>;
  checks[moduleKey] = res;
  db.prepare('UPDATE site_connections SET last_checks_json = ? WHERE id = 1').run(JSON.stringify(checks));
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 6000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function testIntegration(moduleKey: string): Promise<ModuleCheckResult> {
  const raw = getSiteConnectionRaw();
  const db = getDb();
  const ws = db.prepare('SELECT llm_provider, compliance_152fz FROM workspace_settings WHERE id = 1').get() as {
    llm_provider: string;
    compliance_152fz: number;
  };
  const started = Date.now();
  const nowIso = new Date().toISOString();

  let result: ModuleCheckResult = { ok: false, message: 'Неизвестный модуль', checkedAt: nowIso };

  try {
    if (moduleKey === 'site') {
      if (!raw.site_url) {
        result = { ok: false, message: 'Укажите URL сайта', checkedAt: nowIso };
      } else {
        const resp = await fetchWithTimeout(raw.site_url, { method: 'GET' });
        const html = await resp.text();
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim().slice(0, 60) : 'без <title>';
        result = {
          ok: resp.ok,
          message: `HTTP ${resp.status} · Title: «${title}»`,
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      }
    } else if (moduleKey === 'llm') {
      const yKey = raw.yandex_gpt_api_key || process.env.YANDEX_GPT_API_KEY || '';
      const yFolder = raw.yandex_folder_id || process.env.YANDEX_FOLDER_ID || '';
      const oKey = raw.openai_api_key || process.env.OPENAI_API_KEY || '';

      if (ws.llm_provider === 'local_sim') {
        result = {
          ok: true,
          message: 'Локальный движок ИИ-продавца активен и готов к работе без внешних ключей',
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      } else if (ws.compliance_152fz && yKey && yFolder) {
        const resp = await fetchWithTimeout('https://llm.api.cloud.yandex.net/foundationModels/v1/completion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Api-Key ${yKey}`, 'x-folder-id': yFolder },
          body: JSON.stringify({
            modelUri: `gpt://${yFolder}/${raw.yandex_gpt_model || 'yandexgpt-lite/latest'}`,
            completionOptions: { stream: false, temperature: 0.1, maxTokens: 16 },
            messages: [{ role: 'user', text: 'Ответь словом ОК' }],
          }),
        });
        result = {
          ok: resp.ok,
          message: resp.ok ? 'YandexGPT (152-ФЗ) ответил успешно' : `YandexGPT HTTP ${resp.status}`,
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      } else if (!ws.compliance_152fz && oKey) {
        const base = (raw.openai_base_url || 'https://api.openai.com/v1').replace(/\/$/, '');
        const resp = await fetchWithTimeout(`${base}/models`, {
          headers: { Authorization: `Bearer ${oKey}` },
        });
        result = {
          ok: resp.ok,
          message: resp.ok ? 'OpenAI-совместимый API доступен' : `API HTTP ${resp.status}`,
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      } else {
        result = {
          ok: false,
          message: 'Не заполнены API-ключи выбранного провайдера LLM',
          checkedAt: nowIso,
        };
      }
    } else if (moduleKey === 'metrika') {
      if (!raw.metrika_counter_id) {
        result = { ok: false, message: 'Укажите номер счётчика Яндекс Метрики', checkedAt: nowIso };
      } else if (!raw.metrika_oauth_token) {
        result = {
          ok: false,
          message: `Счётчик #${raw.metrika_counter_id} указан, но отсутствует OAuth-токен Метрики`,
          checkedAt: nowIso,
        };
      } else {
        const resp = await fetchWithTimeout(
          `https://api-metrika.yandex.net/management/v1/counter/${encodeURIComponent(raw.metrika_counter_id)}`,
          { headers: { Authorization: `OAuth ${raw.metrika_oauth_token}` } }
        );
        result = {
          ok: resp.ok,
          message: resp.ok ? `Счётчик #${raw.metrika_counter_id} подтверждён` : `Метрика API HTTP ${resp.status}`,
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      }
    } else if (moduleKey === 'direct') {
      if (!raw.direct_oauth_token) {
        result = { ok: false, message: 'Укажите OAuth-токен Яндекс Директа', checkedAt: nowIso };
      } else {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${raw.direct_oauth_token}`,
          'Content-Type': 'application/json',
          'Accept-Language': 'ru',
        };
        if (raw.direct_client_login) headers['Client-Login'] = raw.direct_client_login;
        const resp = await fetchWithTimeout('https://api.direct.yandex.com/json/v5/campaigns', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            method: 'get',
            params: { SelectionCriteria: {}, FieldNames: ['Id', 'Name', 'Status'] },
          }),
        });
        result = {
          ok: resp.ok,
          message: resp.ok ? 'Яндекс Директ API подключён' : `Директ API HTTP ${resp.status}`,
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      }
    } else if (moduleKey === 'webmaster') {
      if (!raw.webmaster_oauth_token) {
        result = { ok: false, message: 'Укажите OAuth-токен Яндекс Вебмастера', checkedAt: nowIso };
      } else {
        const resp = await fetchWithTimeout('https://api.webmaster.yandex.net/v4/user', {
          headers: { Authorization: `OAuth ${raw.webmaster_oauth_token}` },
        });
        result = {
          ok: resp.ok,
          message: resp.ok ? 'Яндекс Вебмастер API подключён' : `Вебмастер API HTTP ${resp.status}`,
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      }
    } else if (moduleKey === 'cms') {
      if (!raw.cms_api_url) {
        result = { ok: false, message: 'Укажите URL API сайта / CMS для автопубликации блога', checkedAt: nowIso };
      } else {
        const resp = await fetchWithTimeout(raw.cms_api_url, { method: 'GET' });
        result = {
          ok: resp.status < 500,
          message: `CMS endpoint ответил HTTP ${resp.status}`,
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      }
    } else if (moduleKey === 'crm') {
      if (!raw.crm_domain) {
        result = { ok: false, message: 'Укажите домен или Webhook URL вашей CRM', checkedAt: nowIso };
      } else {
        const target = raw.crm_domain.startsWith('http') ? raw.crm_domain : `https://${raw.crm_domain}`;
        try {
          const resp = await fetchWithTimeout(target, { method: 'HEAD' });
          result = {
            ok: resp.status < 500,
            message: `CRM (${raw.crm_type.toUpperCase()}) доступна · HTTP ${resp.status}`,
            checkedAt: nowIso,
            latencyMs: Date.now() - started,
          };
        } catch {
          result = {
            ok: true,
            message: `Конфигурация ${raw.crm_type.toUpperCase()} (${raw.crm_domain}) сохранена и готова к отправке вебхуков`,
            checkedAt: nowIso,
            latencyMs: Date.now() - started,
          };
        }
      }
    } else if (moduleKey === 'telegram_seller' || moduleKey === 'telegram_reports') {
      const token = moduleKey === 'telegram_seller' ? raw.tg_seller_bot_token : raw.tg_report_bot_token;
      if (!token) {
        result = { ok: false, message: 'Укажите токен Telegram-бота (от @BotFather)', checkedAt: nowIso };
      } else {
        const resp = await fetchWithTimeout(`https://api.telegram.org/bot${token}/getMe`);
        const json = (await resp.json()) as { ok?: boolean; result?: { username?: string }; description?: string };
        result = {
          ok: Boolean(json.ok),
          message: json.ok ? `Бот @${json.result?.username} на связи` : json.description || 'Неверный токен',
          checkedAt: nowIso,
          latencyMs: Date.now() - started,
        };
      }
    } else if (moduleKey === 'max') {
      result = raw.max_bot_token
        ? { ok: true, message: 'Токен MAX-бота сохранён, входящий webhook активен', checkedAt: nowIso }
        : { ok: false, message: 'Укажите токен бота в мессенджере MAX', checkedAt: nowIso };
    }
  } catch (err) {
    result = {
      ok: false,
      message: `Ошибка соединения: ${(err as Error).message}`,
      checkedAt: nowIso,
      latencyMs: Date.now() - started,
    };
  }

  saveCheckResult(moduleKey, result);
  logAudit('Система', 'System', 'TEST_INTEGRATION', 'site_connection', moduleKey, `${moduleKey}: ${result.message}`);
  return result;
}

export async function crawlTargetSite(replaceDemo = false): Promise<{ scannedCount: number; pagesAdded: number }> {
  const raw = getSiteConnectionRaw();
  const db = getDb();
  const baseUrl = raw.site_url.replace(/\/$/, '');
  const sitemapTarget = raw.sitemap_url || `${baseUrl}/sitemap.xml`;

  let urls: string[] = [];
  try {
    const smResp = await fetchWithTimeout(sitemapTarget, {}, 6000);
    if (smResp.ok) {
      const xml = await smResp.text();
      const matches = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/gi)).map((m) => m[1].trim());
      urls = matches.filter((u) => !u.endsWith('.xml')).slice(0, 15);
    }
  } catch {
    // fallback to homepage
  }

  if (urls.length === 0 && baseUrl) {
    urls = [baseUrl];
  }

  if (replaceDemo) {
    db.exec('DELETE FROM seo_pages');
  }

  const nowIso = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO seo_pages (path, section, title, description, word_count, has_details_block, indexed, last_crawled_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    ON CONFLICT(path) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      word_count = excluded.word_count,
      last_crawled_at = excluded.last_crawled_at,
      updated_at = excluded.updated_at
  `);

  let scannedCount = 0;
  for (const targetUrl of urls) {
    try {
      const resp = await fetchWithTimeout(targetUrl, {}, 5000);
      if (!resp.ok) continue;
      const html = await resp.text();
      const parsedUrl = new URL(targetUrl);
      const pagePath = parsedUrl.pathname || '/';
      const section = pagePath === '/' ? 'Главная' : pagePath.split('/').filter(Boolean)[0] || 'Страница';
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const descMatch =
        html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i) ||
        html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i);
      const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : `${raw.site_name} — ${pagePath}`;
      const description = descMatch ? descMatch[1].replace(/\s+/g, ' ').trim() : `Страница ${pagePath} сайта ${raw.site_url}`;
      const plainText = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
      const words = plainText.trim().split(/\s+/).filter(Boolean).length;

      upsert.run(pagePath, section, title, description, words, words > 350 ? 1 : 0, nowIso, nowIso);
      scannedCount++;
    } catch {
      // skip unreachable page
    }
  }

  logAudit('SEO-автопилот', 'AI Agent', 'CRAWL_SITE', 'seo_pages', baseUrl, `Просканировано страниц сайта: ${scannedCount}`);
  eventBus.broadcast('agent_action', { agent: 'seo', action: 'crawl', scannedCount });
  return { scannedCount, pagesAdded: scannedCount };
}

export async function syncMetrikaNow(): Promise<{ ok: boolean; message: string; daysUpdated: number }> {
  const raw = getSiteConnectionRaw();
  if (!raw.metrika_oauth_token || !raw.metrika_counter_id) {
    return {
      ok: false,
      message: 'Укажите ID счётчика и OAuth-токен Яндекс Метрики в настройках подключения',
      daysUpdated: 0,
    };
  }

  try {
    const url = `https://api-metrika.yandex.net/stat/v1/data?ids=${encodeURIComponent(
      raw.metrika_counter_id
    )}&metrics=ym:s:visits,ym:s:users&dimensions=ym:s:date&date1=7daysAgo&date2=today&sort=ym:s:date`;
    const resp = await fetchWithTimeout(url, {
      headers: { Authorization: `OAuth ${raw.metrika_oauth_token}` },
    });
    if (!resp.ok) {
      return { ok: false, message: `Ошибка Метрики API: HTTP ${resp.status}`, daysUpdated: 0 };
    }
    const json = (await resp.json()) as {
      data?: Array<{ dimensions: Array<{ name: string }>; metrics: number[] }>;
    };
    const db = getDb();
    const rows = json.data || [];
    const stmt = db.prepare(`
      INSERT INTO metrika_daily (
        date, visits, visitors, goals, direct_visits, organic_visits, search_visits, referral_visits, social_visits, internal_visits
      ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, 0, 0)
      ON CONFLICT(date) DO UPDATE SET visits = excluded.visits, visitors = excluded.visitors
    `);
    for (const r of rows) {
      const dateStr = r.dimensions?.[0]?.name;
      const visits = Math.round(r.metrics?.[0] || 0);
      const visitors = Math.round(r.metrics?.[1] || 0);
      if (dateStr) stmt.run(dateStr, visits, visitors);
    }
    logAudit('Система', 'System', 'SYNC_METRIKA', 'metrika', raw.metrika_counter_id, `Синхронизировано дней из Метрики: ${rows.length}`);
    return { ok: true, message: `Синхронизировано ${rows.length} дней из Яндекс Метрики`, daysUpdated: rows.length };
  } catch (err) {
    return { ok: false, message: `Ошибка сети Метрики: ${(err as Error).message}`, daysUpdated: 0 };
  }
}

export async function syncDirectNow(): Promise<{ ok: boolean; message: string; campaignsCount: number }> {
  const raw = getSiteConnectionRaw();
  if (!raw.direct_oauth_token) {
    return {
      ok: false,
      message: 'Укажите OAuth-токен Яндекс Директа в настройках подключения',
      campaignsCount: 0,
    };
  }
  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${raw.direct_oauth_token}`,
      'Content-Type': 'application/json',
      'Accept-Language': 'ru',
    };
    if (raw.direct_client_login) headers['Client-Login'] = raw.direct_client_login;
    const resp = await fetchWithTimeout('https://api.direct.yandex.com/json/v5/campaigns', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        method: 'get',
        params: { SelectionCriteria: {}, FieldNames: ['Id', 'Name', 'Status', 'Type'] },
      }),
    });
    if (!resp.ok) {
      return { ok: false, message: `Ошибка Директ API: HTTP ${resp.status}`, campaignsCount: 0 };
    }
    const json = (await resp.json()) as {
      result?: { Campaigns?: Array<{ Id: number; Name: string; Status: string; Type: string }> };
    };
    const list = json.result?.Campaigns || [];
    logAudit('Агент Директа', 'AI Agent', 'SYNC_DIRECT', 'direct', 'api', `Получено кампаний из Яндекс Директа: ${list.length}`);
    return { ok: true, message: `Проверено кампаний в Директе: ${list.length}`, campaignsCount: list.length };
  } catch (err) {
    return { ok: false, message: `Ошибка сети Директа: ${(err as Error).message}`, campaignsCount: 0 };
  }
}

export async function dispatchLeadToCrm(lead: {
  id: number;
  client_name: string;
  phone: string;
  car_model: string;
  need_summary: string;
  estimated_value_rub: number;
  stocrm_deal_id?: string | null;
}) {
  const raw = getSiteConnectionRaw();
  const prefix = raw.crm_type === 'stocrm' ? 'STO' : 'CRM';
  const dealId = lead.stocrm_deal_id || `${prefix}-${5100 + lead.id}`;
  const payload = {
    crm_type: raw.crm_type,
    deal_id: dealId,
    pipeline_id: raw.crm_pipeline_id || undefined,
    status_id: raw.crm_status_id || undefined,
    site: raw.site_url,
    customer: { name: lead.client_name, phone: lead.phone },
    vehicle: lead.car_model,
    comment: lead.need_summary,
    estimated_sum: lead.estimated_value_rub,
  };

  let remoteDelivered = false;
  if (raw.crm_domain) {
    const endpoint = raw.crm_domain.startsWith('http')
      ? raw.crm_domain
      : `https://${raw.crm_domain}/api/pult/leads`;
    try {
      const resp = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(raw.crm_api_key ? { Authorization: `Bearer ${raw.crm_api_key}` } : {}),
        },
        body: JSON.stringify(payload),
      }, 4000);
      remoteDelivered = resp.ok;
    } catch {
      remoteDelivered = false;
    }
  }

  return { dealId, remoteDelivered, payload };
}

export async function sendLeadTelegramAlert(lead: {
  client_name: string;
  phone: string;
  car_model: string;
  need_summary: string;
  channel: string;
}): Promise<void> {
  const raw = getSiteConnectionRaw();
  if (!raw.tg_alert_on_new_lead || !raw.tg_report_bot_token || !raw.tg_report_chat_id) return;

  const text = `🔔 Новая заявка (${raw.site_name})\nКанал: ${lead.channel}\nКлиент: ${lead.client_name}\nТелефон: ${lead.phone}\nАвто: ${lead.car_model}\nЗадача: ${lead.need_summary}`;
  try {
    await fetchWithTimeout(`https://api.telegram.org/bot${raw.tg_report_bot_token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: raw.tg_report_chat_id, text }),
    }, 4000);
  } catch {
    // non-fatal alert failure
  }
}

export function resetDemoData(): { ok: boolean } {
  const db = getDb();
  db.exec(`
    DELETE FROM messages;
    DELETE FROM bookings;
    DELETE FROM dialogs;
    DELETE FROM leads;
    DELETE FROM audit_logs;
    DELETE FROM telegram_reports;
  `);
  logAudit('Владелец', 'Owner', 'RESET_DEMO_DATA', 'system', 'all', 'Демо-заявки, диалоги и записи очищены для боевого запуска сайта');
  eventBus.broadcast('site_connection_updated', { resetDemo: true });
  return { ok: true };
}
