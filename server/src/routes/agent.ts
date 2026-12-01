import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { logAudit } from '../services/audit.js';
import { eventBus } from '../services/eventBus.js';

export const agentRouter = Router();

function createReleaseSnapshot(summary: string, author = 'Александр'): number {
  const db = getDb();
  const settings = db.prepare('SELECT * FROM workspace_settings WHERE id = 1').get() as Record<string, unknown>;
  const prices = db.prepare('SELECT * FROM services_prices ORDER BY sort_order ASC, id ASC').all();
  const nextVersion = Number(settings.current_release_version) + 1;
  const nowIso = new Date().toISOString();

  const snapshot = {
    ai_enabled: settings.ai_enabled,
    compliance_152fz: settings.compliance_152fz,
    llm_provider: settings.llm_provider,
    llm_model: settings.llm_model,
    system_prompt: settings.system_prompt,
    qualification_rule: settings.qualification_rule,
    booking_start_hour: settings.booking_start_hour,
    booking_end_hour: settings.booking_end_hour,
    cars_per_hour: settings.cars_per_hour,
    work_days: JSON.parse(String(settings.work_days_json || '[]')),
    rules: JSON.parse(String(settings.rules_json || '[]')),
    daily_budget_rub: settings.daily_budget_rub,
    prices,
  };

  db.prepare(`UPDATE workspace_settings SET current_release_version = ?, updated_at = ? WHERE id = 1`).run(nextVersion, nowIso);
  db.prepare(`INSERT INTO consultant_releases (version, author, summary, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    nextVersion,
    author,
    summary,
    JSON.stringify(snapshot),
    nowIso
  );

  return nextVersion;
}

agentRouter.get('/settings', (_req, res) => {
  const db = getDb();
  const settings = db.prepare('SELECT * FROM workspace_settings WHERE id = 1').get() as Record<string, unknown>;
  const usageRows = db.prepare(`SELECT * FROM ai_usage_daily ORDER BY date DESC LIMIT 30`).all() as Array<{
    date: string;
    replies_count: number;
    tokens_total: number;
    cost_rub: number;
  }>;

  const today = usageRows[0] || { replies_count: 0, cost_rub: 0 };
  const weekRows = usageRows.slice(0, 7);
  const weekCost = weekRows.reduce((acc, r) => acc + Number(r.cost_rub), 0);
  const monthCost = usageRows.reduce((acc, r) => acc + Number(r.cost_rub), 0);
  const monthReplies = usageRows.reduce((acc, r) => acc + Number(r.replies_count), 0);

  res.json({
    settings: {
      ...settings,
      ai_enabled: Boolean(settings.ai_enabled),
      compliance_152fz: Boolean(settings.compliance_152fz),
      work_days: JSON.parse(String(settings.work_days_json || '[]')),
      rules: JSON.parse(String(settings.rules_json || '[]')),
    },
    usage: {
      todayCostRub: Number(today.cost_rub.toFixed(2)),
      todayReplies: today.replies_count,
      weekCostRub: Number(weekCost.toFixed(2)),
      weekAvgPerDayRub: Number((weekCost / Math.max(1, weekRows.length)).toFixed(2)),
      monthCostRub: Number(monthCost.toFixed(2)),
      monthReplies,
    },
  });
});

agentRouter.put('/settings', (req, res) => {
  const schema = z.object({
    ai_enabled: z.boolean().optional(),
    compliance_152fz: z.boolean().optional(),
    llm_provider: z.enum(['local_sim', 'yandexgpt', 'gigachat', 'openai_compat']).optional(),
    llm_model: z.string().optional(),
    system_prompt: z.string().min(20).optional(),
    qualification_rule: z.string().min(10).optional(),
    booking_start_hour: z.number().int().min(6).max(16).optional(),
    booking_end_hour: z.number().int().min(12).max(23).optional(),
    cars_per_hour: z.number().int().min(1).max(10).optional(),
    work_days: z.array(z.string()).optional(),
    rules: z.array(z.string()).optional(),
    daily_budget_rub: z.number().min(50).max(50000).optional(),
    summary: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const cur = db.prepare('SELECT * FROM workspace_settings WHERE id = 1').get() as Record<string, unknown>;
  const d = parsed.data;
  const nowIso = new Date().toISOString();

  db.prepare(`
    UPDATE workspace_settings SET
      ai_enabled = ?,
      compliance_152fz = ?,
      llm_provider = ?,
      llm_model = ?,
      system_prompt = ?,
      qualification_rule = ?,
      booking_start_hour = ?,
      booking_end_hour = ?,
      cars_per_hour = ?,
      work_days_json = ?,
      rules_json = ?,
      daily_budget_rub = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    d.ai_enabled !== undefined ? (d.ai_enabled ? 1 : 0) : cur.ai_enabled,
    d.compliance_152fz !== undefined ? (d.compliance_152fz ? 1 : 0) : cur.compliance_152fz,
    d.llm_provider ?? cur.llm_provider,
    d.llm_model ?? cur.llm_model,
    d.system_prompt ?? cur.system_prompt,
    d.qualification_rule ?? cur.qualification_rule,
    d.booking_start_hour ?? cur.booking_start_hour,
    d.booking_end_hour ?? cur.booking_end_hour,
    d.cars_per_hour ?? cur.cars_per_hour,
    d.work_days ? JSON.stringify(d.work_days) : cur.work_days_json,
    d.rules ? JSON.stringify(d.rules) : cur.rules_json,
    d.daily_budget_rub ?? cur.daily_budget_rub,
    nowIso
  );

  const nextVersion = createReleaseSnapshot(d.summary || 'Обновление правил и параметров ИИ-продавца');
  logAudit('Александр', 'Владелец', 'UPDATE_AGENT_SETTINGS', 'release', `v${nextVersion}`, 'Сохранены настройки ИИ-продавца');
  eventBus.broadcast('settings_updated', { releaseVersion: nextVersion });

  res.json({ ok: true, releaseVersion: nextVersion });
});

// --- PRICES ---
agentRouter.get('/prices', (_req, res) => {
  const db = getDb();
  const prices = db.prepare(`SELECT * FROM services_prices WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`).all();
  const settings = db.prepare('SELECT current_release_version, updated_at FROM workspace_settings WHERE id = 1').get();
  res.json({ prices, meta: settings });
});

agentRouter.put('/prices', (req, res) => {
  const schema = z.object({
    prices: z.array(
      z.object({
        id: z.number().optional(),
        name: z.string().min(1),
        category: z.string().default('Кузовной ремонт'),
        price_label: z.string().min(1),
        min_price_rub: z.number().nonnegative().optional(),
        clarification: z.string().default('уточняется по фото'),
      })
    ),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  db.exec('DELETE FROM services_prices');
  const insert = db.prepare(`
    INSERT INTO services_prices (name, category, price_label, min_price_rub, clarification, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);

  parsed.data.prices.forEach((p, idx) => {
    const numMatch = p.price_label.replace(/\s+/g, '').match(/\d+/);
    const minRub = p.min_price_rub !== undefined ? p.min_price_rub : numMatch ? Number(numMatch[0]) : 0;
    insert.run(p.name, p.category, p.price_label, minRub, p.clarification, idx + 1);
  });

  const nextVersion = createReleaseSnapshot(`Обновлён прайс услуг (${parsed.data.prices.length} позиций)`);
  logAudit('Александр', 'Владелец', 'UPDATE_PRICES', 'release', `v${nextVersion}`, `Обновлены цены и услуги (${parsed.data.prices.length} шт.)`);
  eventBus.broadcast('settings_updated', { releaseVersion: nextVersion });

  const prices = db.prepare(`SELECT * FROM services_prices WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`).all();
  res.json({ ok: true, releaseVersion: nextVersion, prices });
});

// --- SALES SCRIPTS ---
agentRouter.get('/scripts', (_req, res) => {
  const db = getDb();
  const scripts = db.prepare(`SELECT * FROM sales_scripts ORDER BY priority ASC, id ASC`).all();
  res.json({ scripts });
});

agentRouter.post('/scripts', (req, res) => {
  const schema = z.object({
    title: z.string().min(2),
    trigger_intent: z.string().min(1),
    category: z.string().default('Квалификация'),
    instruction: z.string().min(5),
    example_reply: z.string().min(5),
    priority: z.number().int().default(10),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const d = parsed.data;
  const info = db
    .prepare(`
      INSERT INTO sales_scripts (title, trigger_intent, category, instruction, example_reply, priority, is_active, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `)
    .run(d.title, d.trigger_intent, d.category, d.instruction, d.example_reply, d.priority, new Date().toISOString());

  const script = db.prepare('SELECT * FROM sales_scripts WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ script });
});

agentRouter.patch('/scripts/:id', (req, res) => {
  const schema = z.object({
    title: z.string().optional(),
    trigger_intent: z.string().optional(),
    category: z.string().optional(),
    instruction: z.string().optional(),
    example_reply: z.string().optional(),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const id = Number(req.params.id);
  const cur = db.prepare('SELECT * FROM sales_scripts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!cur) {
    res.status(404).json({ error: 'Script not found' });
    return;
  }
  const d = parsed.data;
  db.prepare(`
    UPDATE sales_scripts SET
      title = ?, trigger_intent = ?, category = ?, instruction = ?, example_reply = ?, is_active = ?, updated_at = ?
    WHERE id = ?
  `).run(
    d.title ?? cur.title,
    d.trigger_intent ?? cur.trigger_intent,
    d.category ?? cur.category,
    d.instruction ?? cur.instruction,
    d.example_reply ?? cur.example_reply,
    d.is_active !== undefined ? (d.is_active ? 1 : 0) : cur.is_active,
    new Date().toISOString(),
    id
  );
  const script = db.prepare('SELECT * FROM sales_scripts WHERE id = ?').get(id);
  res.json({ script });
});

agentRouter.delete('/scripts/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM sales_scripts WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- RELEASES & ROLLBACK ---
agentRouter.get('/releases', (_req, res) => {
  const db = getDb();
  const releases = db.prepare(`SELECT id, version, author, summary, created_at FROM consultant_releases ORDER BY version DESC`).all();
  res.json({ releases });
});

agentRouter.post('/releases/:version/rollback', (req, res) => {
  const db = getDb();
  const targetVer = Number(req.params.version);
  const rel = db.prepare(`SELECT * FROM consultant_releases WHERE version = ?`).get(targetVer) as
    | { version: number; snapshot_json: string }
    | undefined;
  if (!rel) {
    res.status(404).json({ error: 'Release not found' });
    return;
  }

  const snap = JSON.parse(rel.snapshot_json) as {
    ai_enabled: number | boolean;
    compliance_152fz: number | boolean;
    llm_provider: string;
    llm_model: string;
    system_prompt: string;
    qualification_rule: string;
    booking_start_hour: number;
    booking_end_hour: number;
    cars_per_hour: number;
    work_days: string[];
    rules: string[];
    daily_budget_rub: number;
    prices?: Array<{ name: string; category: string; price_label: string; min_price_rub: number; clarification: string }>;
  };

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE workspace_settings SET
      ai_enabled = ?,
      compliance_152fz = ?,
      llm_provider = ?,
      llm_model = ?,
      system_prompt = ?,
      qualification_rule = ?,
      booking_start_hour = ?,
      booking_end_hour = ?,
      cars_per_hour = ?,
      work_days_json = ?,
      rules_json = ?,
      daily_budget_rub = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    snap.ai_enabled ? 1 : 0,
    snap.compliance_152fz ? 1 : 0,
    snap.llm_provider,
    snap.llm_model,
    snap.system_prompt,
    snap.qualification_rule,
    snap.booking_start_hour,
    snap.booking_end_hour,
    snap.cars_per_hour,
    JSON.stringify(snap.work_days),
    JSON.stringify(snap.rules),
    snap.daily_budget_rub,
    nowIso
  );

  if (Array.isArray(snap.prices) && snap.prices.length > 0) {
    db.exec('DELETE FROM services_prices');
    const insertPrice = db.prepare(`
      INSERT INTO services_prices (name, category, price_label, min_price_rub, clarification, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    snap.prices.forEach((p, idx) => {
      insertPrice.run(p.name, p.category, p.price_label, p.min_price_rub, p.clarification, idx + 1);
    });
  }

  const nextVersion = createReleaseSnapshot(`Откат к конфигурации v${targetVer}`, 'Александр');
  logAudit('Александр', 'Владелец', 'ROLLBACK_RELEASE', 'release', `v${nextVersion}`, `Выполнен откат к состоянию v${targetVer}`);
  eventBus.broadcast('settings_updated', { releaseVersion: nextVersion });

  res.json({ ok: true, restoredFrom: targetVer, releaseVersion: nextVersion });
});
