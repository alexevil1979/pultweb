import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { handleClientMessage } from '../services/aiSeller.js';
import { logAudit } from '../services/audit.js';
import { eventBus } from '../services/eventBus.js';
import { dispatchLeadToCrm } from '../services/siteConnection.js';
import type { WorkspaceSettings } from '../types/models.js';

export const crmRouter = Router();

// --- LEADS ---
crmRouter.get('/leads', (req, res) => {
  const db = getDb();
  const channel = String(req.query.channel || 'all');
  const status = String(req.query.status || 'all');
  const traffic = String(req.query.traffic || 'all');
  const search = String(req.query.search || '').trim().toLowerCase();
  const withBooking = req.query.withBooking === 'true' || req.query.withBooking === '1';
  const includeTest = req.query.includeTest === 'true' || req.query.includeTest === '1';

  const testHiddenCount = (db.prepare(`SELECT COUNT(*) as cnt FROM leads WHERE is_test = 1`).get() as { cnt: number }).cnt;

  let sql = `
    SELECT l.*, b.scheduled_date, b.scheduled_time, b.status as booking_status
    FROM leads l
    LEFT JOIN bookings b ON l.booking_id = b.id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (!includeTest) {
    sql += ` AND l.is_test = 0`;
  }
  if (channel !== 'all') {
    sql += ` AND l.channel = ?`;
    params.push(channel);
  }
  if (status !== 'all') {
    sql += ` AND l.status = ?`;
    params.push(status);
  }
  if (traffic !== 'all') {
    sql += ` AND l.utm_source = ?`;
    params.push(traffic);
  }
  if (withBooking) {
    sql += ` AND l.booking_id IS NOT NULL`;
  }
  if (search) {
    sql += ` AND (LOWER(l.client_name) LIKE ? OR LOWER(l.phone) LIKE ? OR LOWER(l.car_model) LIKE ? OR LOWER(l.need_summary) LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  sql += ` ORDER BY l.created_at DESC, l.id DESC`;
  const leads = db.prepare(sql).all(...params);

  // Status counts for current channel (non-test)
  const countSql = channel !== 'all'
    ? `SELECT status, COUNT(*) as cnt FROM leads WHERE is_test = 0 AND channel = ? GROUP BY status`
    : `SELECT status, COUNT(*) as cnt FROM leads WHERE is_test = 0 GROUP BY status`;
  const countRows = (channel !== 'all' ? db.prepare(countSql).all(channel) : db.prepare(countSql).all()) as Array<{
    status: string;
    cnt: number;
  }>;
  const statusCounts: Record<string, number> = { all: 0, new: 0, in_dialog: 0, qualified: 0, non_target: 0, stocrm: 0 };
  for (const r of countRows) {
    statusCounts[r.status] = Number(r.cnt);
    statusCounts.all += Number(r.cnt);
  }

  res.json({ leads, testHiddenCount: Number(testHiddenCount), statusCounts });
});

crmRouter.get('/leads/export.csv', (_req, res) => {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM leads WHERE is_test = 0 ORDER BY id DESC`).all() as Array<Record<string, unknown>>;
  const header = ['ID', 'Дата', 'Клиент', 'Телефон', 'Автомобиль', 'Что нужно', 'Канал', 'Источник', 'Статус', 'StoCRM ID', 'Оценка ₽'];
  const lines = [
    header.join(';'),
    ...rows.map((r) =>
      [
        r.id,
        r.created_at,
        `"${String(r.client_name).replace(/"/g, '""')}"`,
        r.phone,
        `"${String(r.car_model).replace(/"/g, '""')}"`,
        `"${String(r.need_summary).replace(/"/g, '""')}"`,
        r.channel,
        `"${String(r.source_detail).replace(/"/g, '""')}"`,
        r.status,
        r.stocrm_deal_id || '',
        r.estimated_value_rub,
      ].join(';')
    ),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="pult-leads.csv"');
  res.send('\uFEFF' + lines.join('\n'));
});

crmRouter.post('/leads', (req, res) => {
  const schema = z.object({
    client_name: z.string().min(1),
    phone: z.string().min(3),
    car_model: z.string().default('Не указана'),
    need_summary: z.string().min(1),
    service_category: z.string().default('Кузовной ремонт'),
    channel: z.enum(['form', 'telegram', 'max', 'chat']).default('form'),
    estimated_value_rub: z.number().nonnegative().default(18000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  const d = parsed.data;
  const info = db
    .prepare(`
      INSERT INTO leads (
        created_at, client_name, phone, car_model, need_summary, service_category,
        photo_count, channel, source_detail, utm_source, status, is_test, stocrm_synced, estimated_value_rub
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'Ручное создание', 'direct_brand', 'new', 0, 0, ?)
    `)
    .run(nowIso, d.client_name, d.phone, d.car_model, d.need_summary, d.service_category, d.channel, d.estimated_value_rub);

  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(Number(info.lastInsertRowid));
  eventBus.broadcast('lead_created', lead);
  res.status(201).json({ lead });
});

crmRouter.patch('/leads/:id', (req, res) => {
  const schema = z.object({
    status: z.enum(['new', 'in_dialog', 'qualified', 'non_target', 'stocrm']).optional(),
    car_model: z.string().optional(),
    estimated_value_rub: z.number().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }

  if (parsed.data.status) {
    db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(parsed.data.status, id);
  }
  if (parsed.data.car_model !== undefined) {
    db.prepare('UPDATE leads SET car_model = ? WHERE id = ?').run(parsed.data.car_model, id);
  }
  if (parsed.data.estimated_value_rub !== undefined) {
    db.prepare('UPDATE leads SET estimated_value_rub = ? WHERE id = ?').run(parsed.data.estimated_value_rub, id);
  }

  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  res.json({ lead });
});

crmRouter.post('/leads/:id/sync-stocrm', async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!lead) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }

  const dispatched = await dispatchLeadToCrm({
    id,
    client_name: String(lead.client_name),
    phone: String(lead.phone),
    car_model: String(lead.car_model),
    need_summary: String(lead.need_summary),
    estimated_value_rub: Number(lead.estimated_value_rub || 0),
    stocrm_deal_id: lead.stocrm_deal_id ? String(lead.stocrm_deal_id) : null,
  });

  db.prepare(`UPDATE leads SET status = 'stocrm', stocrm_synced = 1, stocrm_deal_id = ? WHERE id = ?`).run(
    dispatched.dealId,
    id
  );
  logAudit('Оператор', 'РОП', 'SYNC_STOCRM', 'lead', dispatched.dealId, `Заявка #${id} (${lead.client_name}) отправлена в CRM`);
  eventBus.broadcast('agent_action', { agent: 'stocrm', leadId: id, dealId: dispatched.dealId });

  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  res.json({
    ok: true,
    lead: updated,
    remoteDelivered: dispatched.remoteDelivered,
    payload: dispatched.payload,
  });
});

// --- BOOKINGS ---
crmRouter.get('/bookings', (_req, res) => {
  const db = getDb();
  const bookings = db.prepare(`SELECT * FROM bookings ORDER BY scheduled_date ASC, scheduled_time ASC`).all();
  res.json({ bookings });
});

crmRouter.get('/bookings/slots', (req, res) => {
  const db = getDb();
  const dateStr = String(req.query.date || new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const settings = db.prepare('SELECT * FROM workspace_settings WHERE id = 1').get() as unknown as WorkspaceSettings;
  const rows = db
    .prepare(`SELECT scheduled_time, COUNT(*) as cnt FROM bookings WHERE scheduled_date = ? AND status != 'cancelled' GROUP BY scheduled_time`)
    .all(dateStr) as Array<{ scheduled_time: string; cnt: number }>;
  const counts = new Map(rows.map((r) => [r.scheduled_time, Number(r.cnt)]));

  const slots = [];
  for (let h = settings.booking_start_hour; h < settings.booking_end_hour; h++) {
    const time = `${String(h).padStart(2, '0')}:00`;
    const booked = counts.get(time) ?? 0;
    slots.push({
      time,
      booked,
      capacity: settings.cars_per_hour,
      available: booked < settings.cars_per_hour,
    });
  }
  res.json({ date: dateStr, carsPerHour: settings.cars_per_hour, slots });
});

crmRouter.post('/bookings', (req, res) => {
  const schema = z.object({
    lead_id: z.number().nullable().optional(),
    dialog_id: z.number().nullable().optional(),
    client_name: z.string().min(1),
    phone: z.string().min(3),
    car_model: z.string().default('Автомобиль клиента'),
    service_name: z.string().min(1),
    scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    scheduled_time: z.string().min(4),
    notes: z.string().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const d = parsed.data;
  const nowIso = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO bookings (
        lead_id, dialog_id, client_name, phone, car_model, service_name,
        scheduled_date, scheduled_time, status, stocrm_synced, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', 1, ?, ?)
    `)
    .run(
      d.lead_id ?? null,
      d.dialog_id ?? null,
      d.client_name,
      d.phone,
      d.car_model,
      d.service_name,
      d.scheduled_date,
      d.scheduled_time,
      d.notes || 'Запись создана из пульта',
      nowIso
    );
  const bookingId = Number(info.lastInsertRowid);
  const dealId = `STO-${5200 + bookingId}`;

  if (d.lead_id) {
    db.prepare(`UPDATE leads SET booking_id = ?, status = 'stocrm', stocrm_synced = 1, stocrm_deal_id = COALESCE(stocrm_deal_id, ?) WHERE id = ?`).run(
      bookingId,
      dealId,
      d.lead_id
    );
  }
  if (d.dialog_id) {
    db.prepare(`UPDATE dialogs SET has_booking = 1, is_target = 1, status = 'booked' WHERE id = ?`).run(d.dialog_id);
  }

  logAudit('Оператор', 'Мастер', 'CREATE_BOOKING', 'booking', bookingId, `${d.client_name} записан на ${d.scheduled_date} ${d.scheduled_time}`);
  eventBus.broadcast('booking_created', { bookingId, scheduledDate: d.scheduled_date, scheduledTime: d.scheduled_time });

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
  res.status(201).json({ booking });
});

crmRouter.patch('/bookings/:id', (req, res) => {
  const schema = z.object({ status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const id = Number(req.params.id);
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(parsed.data.status, id);
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  res.json({ booking });
});

// --- DIALOGS ---
crmRouter.get('/dialogs', (req, res) => {
  const db = getDb();
  const channel = String(req.query.channel || 'all');
  const tag = String(req.query.tag || 'all');
  const search = String(req.query.search || '').trim().toLowerCase();

  let sql = `SELECT * FROM dialogs WHERE 1=1`;
  const params: unknown[] = [];

  if (channel !== 'all') {
    sql += ` AND channel = ?`;
    params.push(channel);
  }
  if (tag === 'target') sql += ` AND is_target = 1`;
  if (tag === 'booking') sql += ` AND has_booking = 1`;
  if (tag === 'waiting') sql += ` AND status = 'waiting_reply'`;
  if (tag === 'master') sql += ` AND status = 'needs_master'`;
  if (search) {
    sql += ` AND (LOWER(client_name) LIKE ? OR LOWER(car_model) LIKE ? OR LOWER(last_message_preview) LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  sql += ` ORDER BY last_message_at DESC, id DESC`;
  const dialogs = db.prepare(sql).all(...params);

  const counts = db
    .prepare(`
      SELECT
        COUNT(*) as all_cnt,
        SUM(CASE WHEN channel='telegram' THEN 1 ELSE 0 END) as tg_cnt,
        SUM(CASE WHEN channel='max' THEN 1 ELSE 0 END) as max_cnt,
        SUM(CASE WHEN channel='chat' THEN 1 ELSE 0 END) as chat_cnt,
        SUM(CASE WHEN is_target=1 THEN 1 ELSE 0 END) as target_cnt,
        SUM(CASE WHEN has_booking=1 THEN 1 ELSE 0 END) as booking_cnt,
        SUM(CASE WHEN status='waiting_reply' THEN 1 ELSE 0 END) as waiting_cnt,
        SUM(CASE WHEN status='needs_master' THEN 1 ELSE 0 END) as master_cnt
      FROM dialogs
    `)
    .get() as Record<string, number>;

  res.json({ dialogs, counts });
});

crmRouter.get('/dialogs/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const dialog = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!dialog) {
    res.status(404).json({ error: 'Dialog not found' });
    return;
  }
  const messages = db.prepare('SELECT * FROM messages WHERE dialog_id = ? ORDER BY id ASC').all(id);
  const lead = dialog.lead_id ? db.prepare('SELECT * FROM leads WHERE id = ?').get(dialog.lead_id) : null;
  db.prepare('UPDATE dialogs SET unread_count = 0 WHERE id = ?').run(id);
  res.json({ dialog, messages, lead });
});

crmRouter.post('/dialogs/:id/messages', (req, res) => {
  const schema = z.object({ text: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const id = Number(req.params.id);
  const dialog = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(id);
  if (!dialog) {
    res.status(404).json({ error: 'Dialog not found' });
    return;
  }

  const nowIso = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO messages (dialog_id, sender, text, attachments_json, tokens_used, cost_rub, created_at)
      VALUES (?, 'human', ?, '[]', 0, 0, ?)
    `)
    .run(id, parsed.data.text, nowIso);

  // Human reply automatically pauses AI in this dialog!
  db.prepare(`
    UPDATE dialogs
    SET ai_paused = 1, status = 'active', last_message_preview = ?, last_message_at = ?, unread_count = 0
    WHERE id = ?
  `).run(parsed.data.text.slice(0, 120), nowIso, id);

  logAudit('Оператор', 'РОП', 'HUMAN_TAKEOVER', 'dialog', id, `Менеджер перехватил диалог #${id}: ИИ-продавец поставлен на паузу`);
  eventBus.broadcast('message_received', {
    dialogId: id,
    sender: 'human',
    text: parsed.data.text,
    aiPaused: true,
    createdAt: nowIso,
  });

  const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(info.lastInsertRowid));
  const updatedDialog = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(id);
  res.status(201).json({ message, dialog: updatedDialog });
});

crmRouter.post('/dialogs/:id/toggle-ai', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const dialog = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(id) as { ai_paused: number } | undefined;
  if (!dialog) {
    res.status(404).json({ error: 'Dialog not found' });
    return;
  }
  const nextPaused = dialog.ai_paused ? 0 : 1;
  db.prepare('UPDATE dialogs SET ai_paused = ? WHERE id = ?').run(nextPaused, id);
  logAudit('Оператор', 'РОП', nextPaused ? 'PAUSE_AI' : 'RESUME_AI', 'dialog', id, nextPaused ? 'ИИ поставлен на паузу' : 'ИИ снова активен в диалоге');
  const updated = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(id);
  res.json({ dialog: updated });
});

// --- LIVE WEBSITE WIDGET ---
crmRouter.post('/widget/session', (req, res) => {
  const schema = z.object({
    dialogId: z.number().optional(),
    clientName: z.string().optional(),
    carModel: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  const db = getDb();

  if (parsed.success && parsed.data.dialogId) {
    const existing = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(parsed.data.dialogId);
    if (existing) {
      const messages = db.prepare('SELECT * FROM messages WHERE dialog_id = ? ORDER BY id ASC').all(parsed.data.dialogId);
      res.json({ dialog: existing, messages });
      return;
    }
  }

  const nowIso = new Date().toISOString();
  const clientName = (parsed.success && parsed.data.clientName) || 'Гость с сайта';
  const carModel = (parsed.success && parsed.data.carModel) || 'Авто уточняется';

  const leadRes = db
    .prepare(`
      INSERT INTO leads (
        created_at, client_name, phone, car_model, need_summary, service_category,
        photo_count, channel, source_detail, utm_source, status, is_test, stocrm_synced, estimated_value_rub
      ) VALUES (?, ?, 'Не указан', ?, 'Обращение в онлайн-чат сайта', 'Другое', 0, 'chat', 'Чат / Сайт', 'yandex_direct', 'in_dialog', 0, 0, 14000)
    `)
    .run(nowIso, clientName, carModel);
  const leadId = Number(leadRes.lastInsertRowid);

  const dlgRes = db
    .prepare(`
      INSERT INTO dialogs (
        lead_id, channel, client_name, client_handle, car_model, status,
        ai_paused, is_target, has_booking, unread_count, last_message_preview, last_message_at, created_at
      ) VALUES (?, 'chat', ?, 'Онлайн-чат', ?, 'active', 0, 0, 0, 0, 'Открыл онлайн-консультант', ?, ?)
    `)
    .run(leadId, clientName, carModel, nowIso, nowIso);
  const dialogId = Number(dlgRes.lastInsertRowid);
  db.prepare('UPDATE leads SET dialog_id = ? WHERE id = ?').run(dialogId, leadId);

  const welcomeText = 'Здравствуйте! Я онлайн-консультант кузовного цеха в Новокосино. Пришлите фото повреждения или опишите задачу — рассчитаю стоимость за 2 минуты и запишу на бесплатный осмотр.';
  db.prepare(`
    INSERT INTO messages (dialog_id, sender, text, attachments_json, tokens_used, cost_rub, created_at)
    VALUES (?, 'ai', ?, '[]', 0, 0, ?)
  `).run(dialogId, welcomeText, nowIso);

  const dialog = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(dialogId);
  const messages = db.prepare('SELECT * FROM messages WHERE dialog_id = ? ORDER BY id ASC').all(dialogId);
  eventBus.broadcast('lead_created', { leadId, dialogId, channel: 'chat' });
  res.status(201).json({ dialog, messages });
});

crmRouter.post('/widget/message', async (req, res) => {
  const schema = z.object({
    dialogId: z.number(),
    text: z.string().min(1),
    attachments: z
      .array(z.object({ name: z.string(), type: z.string(), url: z.string() }))
      .optional(),
    clientName: z.string().optional(),
    phone: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  try {
    const result = await handleClientMessage(parsed.data);
    const db = getDb();
    const dialog = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(parsed.data.dialogId);
    const messages = db.prepare('SELECT * FROM messages WHERE dialog_id = ? ORDER BY id ASC').all(parsed.data.dialogId);
    res.json({ result, dialog, messages });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});
