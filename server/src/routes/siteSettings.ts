import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { handleClientMessage } from '../services/aiSeller.js';
import { logAudit } from '../services/audit.js';
import { eventBus } from '../services/eventBus.js';
import {
  crawlTargetSite,
  dispatchLeadToCrm,
  getSiteConnectionPublic,
  getSiteConnectionRaw,
  regenerateWebhookSecret,
  resetDemoData,
  sendLeadTelegramAlert,
  syncDirectNow,
  syncMetrikaNow,
  testIntegration,
  updateSiteConnection,
} from '../services/siteConnection.js';

export const siteSettingsRouter = Router();
export const embedRouter = Router();

// --- SITE CONNECTION SETTINGS ---
siteSettingsRouter.get('/site/connection', (_req, res) => {
  res.json({ connection: getSiteConnectionPublic() });
});

siteSettingsRouter.put('/site/connection', (req, res) => {
  const schema = z.object({
    site_url: z.string().min(3).optional(),
    site_name: z.string().min(1).optional(),
    business_city: z.string().optional(),
    business_niche: z.string().optional(),
    contact_phone: z.string().optional(),
    contact_address: z.string().optional(),
    timezone: z.string().optional(),
    sitemap_url: z.string().optional(),
    public_pult_url: z.string().optional(),
    widget_enabled: z.boolean().optional(),
    widget_title: z.string().optional(),
    widget_subtitle: z.string().optional(),
    widget_accent_color: z.string().optional(),
    widget_position: z.enum(['right', 'left']).optional(),
    widget_welcome_message: z.string().optional(),
    allowed_origins: z.string().optional(),
    yandex_gpt_api_key: z.string().optional(),
    yandex_folder_id: z.string().optional(),
    yandex_gpt_model: z.string().optional(),
    gigachat_auth_key: z.string().optional(),
    gigachat_scope: z.string().optional(),
    openai_api_key: z.string().optional(),
    openai_base_url: z.string().optional(),
    openai_model: z.string().optional(),
    metrika_counter_id: z.string().optional(),
    metrika_oauth_token: z.string().optional(),
    metrika_goals: z
      .array(z.object({ key: z.string(), label: z.string(), metrikaGoalId: z.string() }))
      .optional(),
    direct_oauth_token: z.string().optional(),
    direct_client_login: z.string().optional(),
    direct_auto_apply: z.boolean().optional(),
    webmaster_oauth_token: z.string().optional(),
    webmaster_host_id: z.string().optional(),
    webmaster_auto_reindex: z.boolean().optional(),
    cms_type: z.enum(['webhook', 'wordpress', 'bitrix', 'git_static']).optional(),
    cms_api_url: z.string().optional(),
    cms_api_user: z.string().optional(),
    cms_api_token: z.string().optional(),
    cms_blog_endpoint: z.string().optional(),
    cms_seo_meta_endpoint: z.string().optional(),
    cms_auto_publish: z.boolean().optional(),
    crm_type: z.enum(['stocrm', 'bitrix24', 'amocrm', 'custom_webhook']).optional(),
    crm_domain: z.string().optional(),
    crm_api_key: z.string().optional(),
    crm_pipeline_id: z.string().optional(),
    crm_status_id: z.string().optional(),
    crm_auto_sync: z.boolean().optional(),
    tg_seller_bot_token: z.string().optional(),
    tg_report_bot_token: z.string().optional(),
    tg_report_chat_id: z.string().optional(),
    tg_report_schedule: z.string().optional(),
    tg_alert_on_new_lead: z.boolean().optional(),
    tg_alert_on_master_call: z.boolean().optional(),
    max_bot_token: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const updated = updateSiteConnection(parsed.data as Record<string, unknown>);
  res.json({ ok: true, connection: updated });
});

siteSettingsRouter.post('/site/connection/regenerate-secret', (_req, res) => {
  const webhook_secret = regenerateWebhookSecret();
  res.json({ ok: true, webhook_secret });
});

siteSettingsRouter.post('/site/connection/test', async (req, res) => {
  const schema = z.object({
    module: z.enum([
      'site',
      'llm',
      'metrika',
      'direct',
      'webmaster',
      'cms',
      'crm',
      'telegram_seller',
      'telegram_reports',
      'max',
    ]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const result = await testIntegration(parsed.data.module);
  res.json({ result, connection: getSiteConnectionPublic() });
});

siteSettingsRouter.post('/site/connection/crawl', async (req, res) => {
  const schema = z.object({ replaceDemo: z.boolean().default(false) });
  const parsed = schema.safeParse(req.body || {});
  const replaceDemo = parsed.success ? parsed.data.replaceDemo : false;
  const result = await crawlTargetSite(replaceDemo);
  res.json({ ok: true, ...result });
});

siteSettingsRouter.post('/site/connection/sync-metrika', async (_req, res) => {
  const result = await syncMetrikaNow();
  res.json(result);
});

siteSettingsRouter.post('/site/connection/sync-direct', async (_req, res) => {
  const result = await syncDirectNow();
  res.json(result);
});

siteSettingsRouter.post('/site/connection/register-tg-webhook', async (_req, res) => {
  const raw = getSiteConnectionRaw();
  if (!raw.tg_seller_bot_token) {
    res.status(400).json({ ok: false, message: 'Сначала укажите и сохраните токен Telegram-бота продавца' });
    return;
  }
  const baseUrl = (raw.public_pult_url || '').replace(/\/$/, '');
  const webhookUrl = `${baseUrl}/api/webhooks/telegram`;
  try {
    const resp = await fetch(`https://api.telegram.org/bot${raw.tg_seller_bot_token}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: webhookUrl, secret_token: raw.webhook_secret }),
    });
    const json = (await resp.json()) as { ok?: boolean; description?: string };
    logAudit('Система', 'System', 'REGISTER_TG_WEBHOOK', 'telegram', 'seller', `Webhook: ${webhookUrl} (${json.ok ? 'OK' : json.description})`);
    res.json({ ok: Boolean(json.ok), webhookUrl, message: json.description || 'Webhook зарегистрирован' });
  } catch (err) {
    res.status(502).json({ ok: false, message: (err as Error).message });
  }
});

siteSettingsRouter.post('/site/connection/reset-demo', (_req, res) => {
  const result = resetDemoData();
  res.json(result);
});

// --- UNIVERSAL WEBSITE FORM WEBHOOK ---
siteSettingsRouter.post('/webhooks/forms', async (req, res) => {
  const raw = getSiteConnectionRaw();
  const providedSecret = String(req.headers['x-pult-secret'] || req.query.secret || req.body?.secret || '');
  if (!providedSecret || providedSecret !== raw.webhook_secret) {
    res.status(401).json({ error: 'Invalid X-Pult-Secret' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const clientName = String(body.name || body.client_name || body.fio || 'Заявка с сайта').trim();
  const phone = String(body.phone || body.tel || body.contact || 'Не указан').trim();
  const carModel = String(body.car || body.car_model || body.subject || 'Уточняется').trim();
  const needSummary = String(body.message || body.comment || body.need_summary || body.service || 'Заявка с формы сайта').trim();
  const serviceCategory = String(body.category || body.service_category || 'Другое').trim();
  const utmSource = String(body.utm_source || 'site_form').trim();
  const pageUrl = String(body.page || body.url || raw.site_url).trim();
  const sourceDetail = `Форма: ${pageUrl.replace(/^https?:\/\//, '').slice(0, 40)}`;
  const nowIso = new Date().toISOString();

  const db = getDb();
  const info = db
    .prepare(`
      INSERT INTO leads (
        created_at, client_name, phone, car_model, need_summary, service_category,
        photo_count, channel, source_detail, utm_source, status, is_test, stocrm_synced, estimated_value_rub
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 'form', ?, ?, 'new', 0, 0, 15000)
    `)
    .run(nowIso, clientName, phone, carModel, needSummary, serviceCategory, sourceDetail, utmSource);

  const leadId = Number(info.lastInsertRowid);

  if (raw.crm_auto_sync) {
    const dispatched = await dispatchLeadToCrm({
      id: leadId,
      client_name: clientName,
      phone,
      car_model: carModel,
      need_summary: needSummary,
      estimated_value_rub: 15000,
    });
    if (raw.crm_domain) {
      db.prepare(`UPDATE leads SET status = 'stocrm', stocrm_synced = 1, stocrm_deal_id = ? WHERE id = ?`).run(
        dispatched.dealId,
        leadId
      );
    }
  }

  void sendLeadTelegramAlert({
    client_name: clientName,
    phone,
    car_model: carModel,
    need_summary: needSummary,
    channel: 'Форма сайта',
  });

  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
  logAudit('Форма сайта', 'Webhook', 'WEBHOOK_FORM_LEAD', 'lead', leadId, `Получена заявка с сайта от ${clientName} (${phone})`);
  eventBus.broadcast('lead_created', lead);

  res.status(201).json({ ok: true, leadId, lead });
});

// --- INCOMING TELEGRAM SELLER BOT WEBHOOK ---
siteSettingsRouter.post('/webhooks/telegram', async (req, res) => {
  const update = (req.body || {}) as {
    message?: {
      chat?: { id?: number | string; first_name?: string; username?: string };
      text?: string;
      caption?: string;
      photo?: Array<{ file_id: string }>;
    };
  };

  const msg = update.message;
  if (!msg?.chat?.id) {
    res.json({ ok: true, ignored: true });
    return;
  }

  const chatId = String(msg.chat.id);
  const text = (msg.text || msg.caption || (msg.photo ? 'Отправил фото повреждения' : '')).trim();
  if (!text) {
    res.json({ ok: true, empty: true });
    return;
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  const handle = msg.chat.username ? `@${msg.chat.username}` : `tg:${chatId}`;
  const clientName = msg.chat.first_name || handle;

  let dialog = db.prepare(`SELECT * FROM dialogs WHERE channel = 'telegram' AND client_handle = ?`).get(handle) as
    | { id: number }
    | undefined;

  if (!dialog) {
    const leadRes = db
      .prepare(`
        INSERT INTO leads (
          created_at, client_name, phone, car_model, need_summary, service_category,
          photo_count, channel, source_detail, utm_source, status, is_test, stocrm_synced, estimated_value_rub
        ) VALUES (?, ?, 'Не указан', 'Уточняется', ?, 'Другое', 0, 'telegram', 'Telegram Bot', 'telegram', 'in_dialog', 0, 0, 14000)
      `)
      .run(nowIso, clientName, text.slice(0, 140));
    const leadId = Number(leadRes.lastInsertRowid);

    const dlgRes = db
      .prepare(`
        INSERT INTO dialogs (
          lead_id, channel, client_name, client_handle, car_model, status,
          ai_paused, is_target, has_booking, unread_count, last_message_preview, last_message_at, created_at
        ) VALUES (?, 'telegram', ?, ?, 'Уточняется', 'active', 0, 0, 0, 1, ?, ?, ?)
      `)
      .run(leadId, clientName, handle, text.slice(0, 120), nowIso, nowIso);
    const dialogId = Number(dlgRes.lastInsertRowid);
    db.prepare('UPDATE leads SET dialog_id = ? WHERE id = ?').run(dialogId, leadId);
    dialog = { id: dialogId };
  }

  const attachments = msg.photo?.length
    ? [{ name: 'telegram-photo.jpg', type: 'image/jpeg', url: '/tg-photo' }]
    : [];

  const result = await handleClientMessage({
    dialogId: dialog.id,
    text,
    attachments,
    clientName,
  });

  const raw = getSiteConnectionRaw();
  if (result.aiReply && raw.tg_seller_bot_token) {
    void fetch(`https://api.telegram.org/bot${raw.tg_seller_bot_token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: result.aiReply }),
    }).catch(() => {});
  }

  res.json({ ok: true, dialogId: dialog.id, aiReply: result.aiReply });
});

// --- INCOMING MAX MESSENGER WEBHOOK ---
siteSettingsRouter.post('/webhooks/max', async (req, res) => {
  const body = (req.body || {}) as { userId?: string; userName?: string; text?: string };
  const userId = String(body.userId || 'max_guest');
  const clientName = String(body.userName || `MAX ${userId}`);
  const text = String(body.text || '').trim();
  if (!text) {
    res.status(400).json({ error: 'text is required' });
    return;
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  const handle = `max:${userId}`;

  let dialog = db.prepare(`SELECT * FROM dialogs WHERE channel = 'max' AND client_handle = ?`).get(handle) as
    | { id: number }
    | undefined;

  if (!dialog) {
    const leadRes = db
      .prepare(`
        INSERT INTO leads (
          created_at, client_name, phone, car_model, need_summary, service_category,
          photo_count, channel, source_detail, utm_source, status, is_test, stocrm_synced, estimated_value_rub
        ) VALUES (?, ?, 'Не указан', 'Уточняется', ?, 'Другое', 0, 'max', 'MAX Bot', 'max', 'in_dialog', 0, 0, 14000)
      `)
      .run(nowIso, clientName, text.slice(0, 140));
    const leadId = Number(leadRes.lastInsertRowid);

    const dlgRes = db
      .prepare(`
        INSERT INTO dialogs (
          lead_id, channel, client_name, client_handle, car_model, status,
          ai_paused, is_target, has_booking, unread_count, last_message_preview, last_message_at, created_at
        ) VALUES (?, 'max', ?, ?, 'Уточняется', 'active', 0, 0, 0, 1, ?, ?, ?)
      `)
      .run(leadId, clientName, handle, text.slice(0, 120), nowIso, nowIso);
    const dialogId = Number(dlgRes.lastInsertRowid);
    db.prepare('UPDATE leads SET dialog_id = ? WHERE id = ?').run(dialogId, leadId);
    dialog = { id: dialogId };
  }

  const result = await handleClientMessage({ dialogId: dialog.id, text, clientName });
  res.json({ ok: true, dialogId: dialog.id, aiReply: result.aiReply });
});

// --- STANDALONE EMBEDDABLE WIDGET SCRIPT FOR ANY WEBSITE ---
embedRouter.get('/widget.js', (req, res) => {
  const raw = getSiteConnectionRaw();
  const origin = (raw.public_pult_url || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');

  if (!raw.widget_enabled) {
    res.send('/* PULT PRO Widget disabled in site connection settings */');
    return;
  }

  const config = {
    apiBase: origin,
    title: raw.widget_title || 'Консультант',
    subtitle: raw.widget_subtitle || raw.site_name,
    accent: raw.widget_accent_color || '#ff5a1f',
    position: raw.widget_position === 'left' ? 'left' : 'right',
    welcome: raw.widget_welcome_message,
  };

  res.send(`(function(){
  if (window.__PULT_WIDGET_LOADED__) return;
  window.__PULT_WIDGET_LOADED__ = true;
  var cfg = ${JSON.stringify(config)};
  var dialogId = null;
  var isLeft = cfg.position === 'left';
  var sideProp = isLeft ? 'left:20px;' : 'right:20px;';

  var btn = document.createElement('button');
  btn.innerText = '💬 ' + cfg.title;
  btn.setAttribute('style', 'position:fixed;bottom:20px;' + sideProp + 'z-index:99999;background:' + cfg.accent + ';color:#fff;border:none;border-radius:999px;padding:12px 18px;font:600 13px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 10px 25px rgba(0,0,0,.25);');

  var box = document.createElement('div');
  box.setAttribute('style', 'display:none;position:fixed;bottom:76px;' + sideProp + 'z-index:99999;width:350px;max-width:calc(100vw - 32px);height:480px;background:#fff;color:#111;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.3);overflow:hidden;font-family:system-ui,sans-serif;flex-direction:column;border:1px solid #e4e4e7;');

  var hdr = document.createElement('div');
  hdr.setAttribute('style', 'padding:12px 14px;background:#fafafa;border-bottom:1px solid #e4e4e7;display:flex;justify-content:space-between;align-items:center;');
  hdr.innerHTML = '<div><div style="font-weight:700;font-size:14px;">' + cfg.title + ' <span style="color:#10b981;font-size:11px;">● в сети</span></div><div style="font-size:11px;color:#71717a;">' + cfg.subtitle + '</div></div>';
  var closeBtn = document.createElement('button');
  closeBtn.innerText = '✕';
  closeBtn.setAttribute('style', 'border:none;background:transparent;font-size:16px;cursor:pointer;color:#71717a;');
  hdr.appendChild(closeBtn);

  var msgs = document.createElement('div');
  msgs.setAttribute('style', 'flex:1;overflow-y:auto;padding:12px;background:#f9fafb;display:flex;flex-direction:column;gap:8px;');

  var form = document.createElement('form');
  form.setAttribute('style', 'display:flex;gap:6px;padding:10px;border-top:1px solid #e4e4e7;background:#fff;');
  var inp = document.createElement('input');
  inp.placeholder = 'Опишите задачу или оставьте телефон...';
  inp.setAttribute('style', 'flex:1;border:1px solid #e4e4e7;border-radius:10px;padding:8px 10px;font-size:13px;outline:none;');
  var sendBtn = document.createElement('button');
  sendBtn.type = 'submit';
  sendBtn.innerText = '➤';
  sendBtn.setAttribute('style', 'background:' + cfg.accent + ';color:#fff;border:none;border-radius:10px;padding:0 14px;cursor:pointer;font-weight:700;');
  form.appendChild(inp);
  form.appendChild(sendBtn);

  box.appendChild(hdr);
  box.appendChild(msgs);
  box.appendChild(form);
  document.body.appendChild(btn);
  document.body.appendChild(box);

  function addBubble(sender, text) {
    var d = document.createElement('div');
    var isMe = sender === 'client';
    d.setAttribute('style', 'max-width:84%;padding:8px 12px;border-radius:12px;font-size:13px;line-height:1.4;align-self:' + (isMe ? 'flex-end;background:' + cfg.accent + ';color:#fff;' : 'flex-start;background:#fff;color:#18181b;border:1px solid #e4e4e7;'));
    d.innerText = text;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function ensureSession() {
    if (dialogId) return Promise.resolve(dialogId);
    return fetch(cfg.apiBase + '/api/widget/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }).then(function(r){ return r.json(); }).then(function(data){
      dialogId = data.dialog.id;
      msgs.innerHTML = '';
      addBubble('ai', cfg.welcome);
      return dialogId;
    });
  }

  btn.onclick = function() {
    box.style.display = 'flex';
    btn.style.display = 'none';
    ensureSession();
  };
  closeBtn.onclick = function() {
    box.style.display = 'none';
    btn.style.display = 'block';
  };
  form.onsubmit = function(e) {
    e.preventDefault();
    var text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    addBubble('client', text);
    ensureSession().then(function(id){
      return fetch(cfg.apiBase + '/api/widget/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dialogId: id, text: text })
      });
    }).then(function(r){ return r.json(); }).then(function(data){
      if (data.result && data.result.aiReply) addBubble('ai', data.result.aiReply);
    });
  };
})();`);
});
