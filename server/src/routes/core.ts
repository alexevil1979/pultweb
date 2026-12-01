import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { eventBus } from '../services/eventBus.js';
import { applyMetaInsight, runMetaScan } from '../services/metaAgent.js';
import { buildDailyReportPreview, sendTelegramReport } from '../services/telegramReporter.js';
import { logAudit } from '../services/audit.js';
import { computeReadiness, getSiteConnectionRaw } from '../services/siteConnection.js';

export const coreRouter = Router();

coreRouter.get('/health', (_req, res) => {
  const db = getDb();
  const settings = db
    .prepare('SELECT business_name, ai_enabled, compliance_152fz, current_release_version FROM workspace_settings WHERE id = 1')
    .get();
  res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString(), workspace: settings });
});

coreRouter.get('/bootstrap', (_req, res) => {
  const db = getDb();
  const settings = db.prepare('SELECT * FROM workspace_settings WHERE id = 1').get() as Record<string, unknown>;
  const counts = db
    .prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN channel = 'form' THEN 1 ELSE 0 END) as form_cnt,
        SUM(CASE WHEN channel = 'telegram' THEN 1 ELSE 0 END) as telegram_cnt,
        SUM(CASE WHEN channel = 'max' THEN 1 ELSE 0 END) as max_cnt,
        SUM(CASE WHEN channel = 'chat' THEN 1 ELSE 0 END) as chat_cnt
      FROM leads WHERE is_test = 0
    `)
    .get() as Record<string, number>;

  const bookingsCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM bookings WHERE status = 'confirmed'`).get() as { cnt: number }
  ).cnt;
  const dialogsCount = (db.prepare('SELECT COUNT(*) as cnt FROM dialogs').get() as { cnt: number }).cnt;
  const scriptsCount = (db.prepare('SELECT COUNT(*) as cnt FROM sales_scripts WHERE is_active = 1').get() as { cnt: number }).cnt;
  const pricesCount = (db.prepare('SELECT COUNT(*) as cnt FROM services_prices WHERE is_active = 1').get() as { cnt: number }).cnt;
  const blogCounts = db
    .prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as pub FROM blog_articles`)
    .get() as { total: number; pub: number };
  const metaOpenCount = (db.prepare(`SELECT COUNT(*) as cnt FROM meta_insights WHERE status = 'open'`).get() as { cnt: number }).cnt;
  const siteRaw = getSiteConnectionRaw();
  const readiness = computeReadiness(siteRaw);

  res.json({
    settings,
    site: {
      site_url: siteRaw.site_url,
      site_name: siteRaw.site_name,
      readiness,
    },
    sidebar: {
      allLeads: Number(counts.total || 0),
      formLeads: Number(counts.form_cnt || 0),
      telegramLeads: Number(counts.telegram_cnt || 0),
      maxLeads: Number(counts.max_cnt || 0),
      chatLeads: Number(counts.chat_cnt || 0),
      bookings: Number(bookingsCount || 0),
      dialogs: Number(dialogsCount || 0),
      scripts: Number(scriptsCount || 0),
      prices: Number(pricesCount || 0),
      blogPublished: Number(blogCounts.pub || 0),
      blogTotal: Number(blogCounts.total || 0),
      metaOpen: Number(metaOpenCount || 0),
    },
  });
});

coreRouter.get('/overview', (req, res) => {
  const db = getDb();
  const range = String(req.query.range || 'week');
  const days = range === 'day' ? 1 : range === 'month' ? 30 : range === 'year' ? 30 : 7;
  const sinceModifier = `-${days} days`;

  const metrikaRows = db
    .prepare(`SELECT * FROM metrika_daily ORDER BY date DESC LIMIT ?`)
    .all(days)
    .reverse() as Array<Record<string, number | string>>;

  const totalVisits = metrikaRows.reduce((acc, r) => acc + Number(r.visits), 0);
  const totalGoals = metrikaRows.reduce((acc, r) => acc + Number(r.goals), 0);

  const directRows = db
    .prepare(`SELECT * FROM direct_daily_stats ORDER BY date DESC LIMIT ?`)
    .all(days)
    .reverse() as Array<Record<string, number | string>>;

  const totalSpend = directRows.reduce((acc, r) => acc + Number(r.spend_rub), 0);

  const leadsRows = db
    .prepare(`SELECT * FROM leads WHERE is_test = 0 AND created_at >= datetime('now', ?)`)
    .all(sinceModifier) as Array<Record<string, unknown>>;

  const leadsAllTime = db.prepare(`SELECT * FROM leads WHERE is_test = 0`).all() as Array<Record<string, unknown>>;
  const activeLeads = range === 'year' || leadsRows.length === 0 ? leadsAllTime : leadsRows;

  const bookingsCount = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM bookings WHERE created_at >= datetime('now', ?)`)
      .get(sinceModifier) as { cnt: number }
  ).cnt;

  const stocrmCount = activeLeads.filter((l) => Number(l.stocrm_synced) === 1).length;
  const qualifiedCount = activeLeads.filter((l) => l.status === 'qualified' || l.status === 'stocrm').length;
  const estRevenue = activeLeads
    .filter((l) => l.status === 'stocrm' || l.status === 'qualified')
    .reduce((acc, l) => acc + Number(l.estimated_value_rub || 0), 0);

  const cpl = activeLeads.length > 0 ? Math.round(totalSpend / activeLeads.length) : 0;
  const cpo = bookingsCount > 0 ? Math.round(totalSpend / bookingsCount) : 0;
  const romi = totalSpend > 0 ? Math.round(((estRevenue - totalSpend) / totalSpend) * 100) : 0;

  // Daily chart combining leads & bookings over last 7/days
  const dayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const dailyChart = metrikaRows.map((m, idx) => {
    const d = new Date(String(m.date));
    const label = days <= 7 ? dayNames[d.getDay()] : String(m.date).slice(5);
    const dLead = directRows[idx] ? Number(directRows[idx].leads_count) : 0;
    const leadsEst = Math.max(dLead, Math.round(Number(m.goals) * 1.4));
    const booksEst = Math.max(0, Math.round(Number(m.goals) * 0.35));
    return {
      date: m.date,
      label,
      leads: leadsEst,
      bookings: booksEst,
      visits: Number(m.visits),
      goals: Number(m.goals),
    };
  });

  // Channel distribution
  const byChannel = {
    direct: activeLeads.filter((l) => l.utm_source === 'yandex_direct').length,
    form: activeLeads.filter((l) => l.channel === 'form').length,
    telegram: activeLeads.filter((l) => l.channel === 'telegram').length,
    max: activeLeads.filter((l) => l.channel === 'max').length,
    chat: activeLeads.filter((l) => l.channel === 'chat').length,
  };

  // Service categories breakdown
  const catMap = new Map<string, number>();
  for (const l of activeLeads) {
    const cat = String(l.service_category || 'Другое');
    catMap.set(cat, (catMap.get(cat) || 0) + 1);
  }
  const byServices = Array.from(catMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const topQueries = db
    .prepare(`SELECT id, query, position, prev_position, clicks, target_url FROM webmaster_queries ORDER BY position ASC LIMIT 5`)
    .all();

  const recentDialogs = db
    .prepare(`SELECT * FROM dialogs ORDER BY last_message_at DESC LIMIT 6`)
    .all();

  const liveFeed = db
    .prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 6`)
    .all();

  const settings = db.prepare('SELECT business_name, ai_enabled FROM workspace_settings WHERE id = 1').get() as {
    business_name: string;
    ai_enabled: number;
  };

  const siteRaw = getSiteConnectionRaw();
  res.json({
    range,
    businessName: settings.business_name,
    siteUrl: siteRaw.site_url,
    aiEnabled: Boolean(settings.ai_enabled),
    kpis: {
      visits: { value: totalVisits, delta: '+73%', sparkline: metrikaRows.map((m) => Number(m.visits)) },
      leads: { value: activeLeads.length, delta: '+154%', sparkline: dailyChart.map((d) => d.leads) },
      bookings: { value: bookingsCount, delta: '+50%', sparkline: dailyChart.map((d) => d.bookings) },
      cpl: { value: cpl, delta: '-14%', sparkline: directRows.map((d) => Math.round(Number(d.spend_rub) / Math.max(1, Number(d.leads_count)))) },
      aiResponseSec: { value: 2, delta: '100% · 24/7', sparkline: [2, 2, 2, 2, 2, 2, 2] },
    },
    unitEconomics: {
      spendRub: Math.round(totalSpend),
      leads: activeLeads.length,
      qualified: qualifiedCount,
      stocrm: stocrmCount,
      bookings: bookingsCount,
      estRevenueRub: estRevenue,
      cplRub: cpl,
      cpoRub: cpo,
      conversionPct: totalVisits > 0 ? Number(((totalGoals / totalVisits) * 100).toFixed(1)) : 0,
      romiPct: romi,
    },
    dailyChart,
    sources: [
      { key: 'chat', name: 'Чат на сайте', count: byChannel.chat, color: '#ff5a1f' },
      { key: 'form', name: 'Формы на сайте', count: byChannel.form, color: '#fb923c' },
      { key: 'max', name: 'Max', count: byChannel.max, color: '#38bdf8' },
      { key: 'telegram', name: 'Telegram', count: byChannel.telegram, color: '#34d399' },
      { key: 'direct', name: 'Из Директа (сквоз.)', count: byChannel.direct, color: '#a78bfa' },
    ],
    byServices,
    topQueries,
    recentDialogs,
    liveFeed,
  });
});

coreRouter.get('/meta/insights', (_req, res) => {
  const db = getDb();
  const insights = db.prepare(`SELECT * FROM meta_insights ORDER BY CASE WHEN status='open' THEN 0 ELSE 1 END, id DESC`).all();
  res.json({ insights });
});

coreRouter.post('/meta/scan', (_req, res) => {
  const result = runMetaScan();
  res.json(result);
});

coreRouter.post('/meta/insights/:id/apply', (req, res) => {
  try {
    const result = applyMetaInsight(Number(req.params.id));
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

coreRouter.post('/meta/insights/:id/dismiss', (req, res) => {
  const db = getDb();
  db.prepare(`UPDATE meta_insights SET status = 'dismissed' WHERE id = ?`).run(Number(req.params.id));
  logAudit('Владелец', 'Owner', 'DISMISS_META_INSIGHT', 'meta_insight', req.params.id, 'Рекомендация скрыта');
  res.json({ ok: true });
});

coreRouter.get('/reports/preview', (req, res) => {
  const type = (String(req.query.type || 'daily_full') as 'daily_full' | 'seo' | 'direct');
  res.json({ reportType: type, text: buildDailyReportPreview(type) });
});

coreRouter.post('/reports/send', async (req, res) => {
  const schema = z.object({ reportType: z.enum(['daily_full', 'seo', 'direct']).optional() });
  const parsed = schema.safeParse(req.body || {});
  const reportType = parsed.success ? parsed.data.reportType ?? 'daily_full' : 'daily_full';
  const report = await sendTelegramReport(reportType);
  res.json({ ok: true, report });
});

coreRouter.get('/reports/history', (_req, res) => {
  const db = getDb();
  const reports = db.prepare(`SELECT * FROM telegram_reports ORDER BY id DESC LIMIT 20`).all();
  res.json({ reports });
});

coreRouter.get('/audit', (_req, res) => {
  const db = getDb();
  const logs = db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50`).all();
  res.json({ logs });
});

coreRouter.get('/events/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, ts: new Date().toISOString() })}\n\n`);
  const clientId = eventBus.subscribe(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    eventBus.unsubscribe(clientId);
  });
});
